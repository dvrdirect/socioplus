import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  buildDashboardPayload,
  fetchDashboardTickets,
  formatMoney,
} from '../dashboardPayload.js';
import Notice from '../components/Notice.jsx';
import ProductSheet from '../components/ProductSheet.jsx';
import './catalog.css';

const PAGE_SIZE = 24;
const VIEW_KEY = 'socioplus-catalogo-vista';
const SEARCH_MIN = 2;
const SEARCH_DEBOUNCE_MS = 250;

/* ---------- Utilidades ---------- */

function stripAccents(value) {
  return (value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function norm(value) {
  return stripAccents(value).toLowerCase();
}

/** "DD/MM/YYYY" -> timestamp (0 si no se puede interpretar). */
function parseFecha(fecha) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(fecha || '');
  if (!m) return 0;
  return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime();
}

function monogram(marca, descripcion) {
  const words = (marca || '').trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (descripcion || '?').trim().slice(0, 1).toUpperCase();
}

/** Divide el texto en tramos, marcando las coincidencias (sin acentos ni mayúsculas). */
function highlightParts(text, query) {
  const nQuery = norm(query);
  if (!nQuery) return [{ text, hit: false }];
  const map = [];
  let nText = '';
  for (let i = 0; i < text.length; i++) {
    const ch = stripAccents(text[i]).toLowerCase();
    if (ch.length === 0) continue;
    for (let j = 0; j < ch.length; j++) {
      map.push(i);
      nText += ch[j];
    }
  }
  const parts = [];
  let from = 0;
  let idx = nText.indexOf(nQuery);
  while (idx !== -1) {
    const start = map[idx];
    const end = map[idx + nQuery.length - 1] + 1;
    if (start > from) parts.push({ text: text.slice(from, start), hit: false });
    parts.push({ text: text.slice(start, end), hit: true });
    from = end;
    idx = nText.indexOf(nQuery, idx + nQuery.length);
  }
  if (from < text.length) parts.push({ text: text.slice(from), hit: false });
  return parts.filter((p) => p.text);
}

function Highlighted({ text, query }) {
  if (!query) return text;
  return highlightParts(text, query).map((p, i) =>
    p.hit ? (
      <mark key={i} className="catalogo-resaltado">
        {p.text}
      </mark>
    ) : (
      <span key={i}>{p.text}</span>
    ),
  );
}

/** Agrupa los artículos de todos los tickets por código de artículo. */
function buildProducts(tickets) {
  const byCode = new Map();
  for (const t of tickets || []) {
    for (const a of t.articulos || []) {
      const key = a.codigo || a.descripcion;
      let p = byCode.get(key);
      if (!p) {
        p = {
          codigo: a.codigo,
          descripcion: a.descripcion,
          marca: a.categoria?.marca || '',
          departamento: a.categoria?.departamento || '',
          categoria: a.categoria?.categoria || '',
          occurrences: [],
        };
        byCode.set(key, p);
      }
      p.occurrences.push({
        ticket_id: t.ticket_id,
        fecha: t.fecha,
        cantidad: a.cantidad,
        precio_unitario: a.precio_unitario,
      });
    }
  }
  return [...byCode.values()].map((p) => {
    const occ = [...p.occurrences].sort((a, b) => parseFecha(b.fecha) - parseFecha(a.fecha));
    return {
      ...p,
      occurrences: occ,
      ticketCount: new Set(occ.map((o) => o.ticket_id)).size,
      lastPrice: occ[0].precio_unitario,
      lastSeenFecha: occ[0].fecha,
      lastSeenTicketId: occ[0].ticket_id,
      lastSeenTs: parseFecha(occ[0].fecha),
    };
  });
}

function pathMatches(product, path) {
  if (path.length >= 1 && product.departamento !== path[0]) return false;
  if (path.length >= 2 && product.categoria !== path[1]) return false;
  if (path.length >= 3 && product.marca !== path[2]) return false;
  return true;
}

/** Hijos del nodo actual en la jerarquía de gastos, por monto descendente. */
function childrenOf(hierarchy, path) {
  const byTotalDesc = (a, b) => b.total - a.total;
  if (path.length === 0) {
    return [...(hierarchy || [])]
      .sort(byTotalDesc)
      .map((d) => ({ name: d.departamento, total: d.total }));
  }
  if (path.length === 1) {
    const d = (hierarchy || []).find((x) => x.departamento === path[0]);
    return [...(d?.categorias || [])]
      .sort(byTotalDesc)
      .map((c) => ({ name: c.categoria, total: c.total }));
  }
  if (path.length === 2) {
    const d = (hierarchy || []).find((x) => x.departamento === path[0]);
    const c = (d?.categorias || []).find((x) => x.categoria === path[1]);
    return [...(c?.marcas || [])]
      .sort(byTotalDesc)
      .map((m) => ({ name: m.marca, total: m.total }));
  }
  return [];
}

function sortProducts(list, sort) {
  const copy = [...list];
  if (sort === 'nombre') return copy.sort((a, b) => a.descripcion.localeCompare(b.descripcion, 'es-MX'));
  if (sort === 'precio') return copy.sort((a, b) => b.lastPrice - a.lastPrice);
  return copy.sort(
    (a, b) => b.lastSeenTs - a.lastSeenTs || a.descripcion.localeCompare(b.descripcion, 'es-MX'),
  );
}

function defaultView() {
  try {
    const saved = window.localStorage.getItem(VIEW_KEY);
    if (saved === 'lista' || saved === 'cuadricula') return saved;
  } catch {
    /* almacenamiento no disponible: se usa el valor por omisión */
  }
  return window.matchMedia('(min-width: 640px)').matches ? 'cuadricula' : 'lista';
}

const ICON_SEARCH = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <line x1="16.5" y1="16.5" x2="21" y2="21" />
  </svg>
);

const ICON_LIST = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <line x1="8" y1="6" x2="21" y2="6" />
    <line x1="8" y1="12" x2="21" y2="12" />
    <line x1="8" y1="18" x2="21" y2="18" />
    <line x1="3" y1="6" x2="3.01" y2="6" />
    <line x1="3" y1="12" x2="3.01" y2="12" />
    <line x1="3" y1="18" x2="3.01" y2="18" />
  </svg>
);

const ICON_GRID = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <rect x="14" y="14" width="7" height="7" rx="1" />
  </svg>
);

export default function Catalogo() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tickets, setTickets] = useState(null);
  const [payload, setPayload] = useState(null);
  const [error, setError] = useState(false);
  const [online, setOnline] = useState(
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [view, setView] = useState(defaultView);
  const [sort, setSort] = useState('recientes');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [showAllTiles, setShowAllTiles] = useState(false);
  const [expanded, setExpanded] = useState(new Set());
  const [treeFocusKey, setTreeFocusKey] = useState(null);
  const searchInputRef = useRef(null);

  /* Nivel actual y producto abierto, reflejados en la URL para compartir y Atrás. */
  const path = useMemo(() => {
    const p = [];
    const dep = searchParams.get('departamento');
    const cat = searchParams.get('categoria');
    const mar = searchParams.get('marca');
    if (dep) p.push(dep);
    if (p.length === 1 && cat) p.push(cat);
    if (p.length === 2 && mar) p.push(mar);
    return p;
  }, [searchParams]);
  const openProductCode = searchParams.get('producto');

  function paramsForPath(nextPath, extra = {}) {
    const params = {};
    if (nextPath[0]) params.departamento = nextPath[0];
    if (nextPath[1]) params.categoria = nextPath[1];
    if (nextPath[2]) params.marca = nextPath[2];
    return { ...params, ...extra };
  }

  function goToPath(nextPath) {
    setSearchParams(paramsForPath(nextPath), { replace: false });
  }

  function openProduct(codigo) {
    setSearchParams(paramsForPath(path, { producto: codigo }));
  }

  function closeProduct() {
    setSearchParams(paramsForPath(path));
  }

  function load() {
    setError(false);
    fetchDashboardTickets()
      .then((t) => {
        setTickets(t);
        setPayload(buildDashboardPayload(t));
      })
      .catch(() => setError(true));
  }

  useEffect(load, []);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  /* Debounce de 250 ms en el buscador. */
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [query]);

  /* Al cambiar de nivel o de búsqueda se vuelve a la primera página de resultados. */
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
    setShowAllTiles(false);
  }, [path.join(' › '), debouncedQuery, sort]); // eslint-disable-line react-hooks/exhaustive-deps

  const products = useMemo(() => buildProducts(tickets), [tickets]);
  const hierarchy = payload?.gastos_por_categoria_jerarquica || [];

  const searching = debouncedQuery.trim().length >= SEARCH_MIN;
  const searchNorm = norm(debouncedQuery.trim());

  const searchResults = useMemo(() => {
    if (!searching) return [];
    return products.filter((p) => norm(p.descripcion).includes(searchNorm));
  }, [searching, products, searchNorm]);

  const children = useMemo(() => childrenOf(hierarchy, path), [hierarchy, path]);
  const nodeProducts = useMemo(
    () => products.filter((p) => pathMatches(p, path)),
    [products, path],
  );
  const shownProducts = useMemo(
    () => sortProducts(searching ? searchResults : nodeProducts, sort),
    [searching, searchResults, nodeProducts, sort],
  );
  const visibleProducts = shownProducts.slice(0, visibleCount);

  const selectedProduct = useMemo(
    () => products.find((p) => String(p.codigo) === String(openProductCode)) || null,
    [products, openProductCode],
  );

  /* El árbol de escritorio mantiene expandidos los ancestros del nivel actual. */
  useEffect(() => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (path[0]) next.add(path[0]);
      if (path[1]) next.add(`${path[0]} › ${path[1]}`);
      return next;
    });
  }, [path.join(' › ')]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Nodos visibles del árbol (aplanado según lo expandido). */
  const treeNodes = useMemo(() => {
    const out = [];
    [...hierarchy]
      .sort((a, b) => b.total - a.total)
      .forEach((d) => {
        const dKey = d.departamento;
        const dExpanded = expanded.has(dKey);
        out.push({
          key: dKey,
          path: [d.departamento],
          depth: 0,
          name: d.departamento,
          total: d.total,
          hasChildren: (d.categorias || []).length > 0,
          expanded: dExpanded,
        });
        if (!dExpanded) return;
        [...(d.categorias || [])]
          .sort((a, b) => b.total - a.total)
          .forEach((c) => {
            const cKey = `${dKey} › ${c.categoria}`;
            const cExpanded = expanded.has(cKey);
            out.push({
              key: cKey,
              path: [d.departamento, c.categoria],
              depth: 1,
              name: c.categoria,
              total: c.total,
              hasChildren: (c.marcas || []).length > 0,
              expanded: cExpanded,
            });
            if (!cExpanded) return;
            [...(c.marcas || [])]
              .sort((a, b) => b.total - a.total)
              .forEach((m) => {
                out.push({
                  key: `${cKey} › ${m.marca}`,
                  path: [d.departamento, c.categoria, m.marca],
                  depth: 2,
                  name: m.marca,
                  total: m.total,
                  hasChildren: false,
                  expanded: false,
                });
              });
          });
      });
    return out;
  }, [hierarchy, expanded]);

  const selectedKey = path.join(' › ');

  function toggleExpand(key) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function selectTreeNode(node) {
    if (node.hasChildren && !node.expanded) toggleExpand(node.key);
    goToPath(node.path);
  }

  function focusTreeKey(key) {
    const el = document.querySelector(`[data-tree-key="${CSS.escape(key)}"]`);
    if (el) el.focus();
  }

  function handleTreeKeyDown(e) {
    const row = e.target.closest('[data-tree-key]');
    if (!row) return;
    const key = row.getAttribute('data-tree-key');
    const idx = treeNodes.findIndex((n) => n.key === key);
    if (idx === -1) return;
    const node = treeNodes[idx];
    if (e.key === 'ArrowDown' && treeNodes[idx + 1]) {
      e.preventDefault();
      focusTreeKey(treeNodes[idx + 1].key);
    } else if (e.key === 'ArrowUp' && treeNodes[idx - 1]) {
      e.preventDefault();
      focusTreeKey(treeNodes[idx - 1].key);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (node.hasChildren && !node.expanded) toggleExpand(node.key);
      else if (node.hasChildren) {
        const firstChild = treeNodes[idx + 1];
        if (firstChild && firstChild.depth === node.depth + 1) focusTreeKey(firstChild.key);
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (node.hasChildren && node.expanded) toggleExpand(node.key);
      else if (node.depth > 0) focusTreeKey(node.path.slice(0, -1).join(' › '));
    }
  }

  function changeView(next) {
    setView(next);
    try {
      window.localStorage.setItem(VIEW_KEY, next);
    } catch {
      /* sin almacenamiento: la preferencia solo dura esta sesión */
    }
  }

  function countUnder(childPath) {
    return products.filter((p) => pathMatches(p, childPath)).length;
  }

  const visibleTiles = showAllTiles ? children : children.slice(0, 6);
  const empty = payload && (!tickets || tickets.length === 0);
  const loading = !payload && !error;

  /* ---------- Estados ---------- */

  if (error && !payload) {
    return (
      <div className="catalogo">
        <Link className="catalogo-volver" to="/panel">
          ← Volver al panel
        </Link>
        <h1>Catálogo</h1>
        {!online && (
          <p className="catalogo-offline" role="status">
            Sin conexión. Mostrando los últimos datos guardados
          </p>
        )}
        <Notice variant="error" role="alert">
          <strong>No pudimos cargar el catálogo</strong>
          <br />
          Revisa tu conexión e inténtalo de nuevo.
        </Notice>
        <button type="button" onClick={load}>
          Reintentar
        </button>
        <p className="catalogo-legal">
          SocioPlus es una app independiente; no es oficial ni está afiliada a Costco
        </p>
      </div>
    );
  }

  if (empty) {
    return (
      <div className="catalogo">
        <Link className="catalogo-volver" to="/panel">
          ← Volver al panel
        </Link>
        <h1>Catálogo</h1>
        {!online && (
          <p className="catalogo-offline" role="status">
            Sin conexión. Mostrando los últimos datos guardados
          </p>
        )}
        <div className="card catalogo-vacio">
          <h2>Tu catálogo se arma con tus tickets</h2>
          <p>
            Registra tu primer ticket y aquí verás tus productos organizados por departamento,
            categoría y marca.
          </p>
          <Link className="btn btn-block" to="/tickets">
            Registrar un ticket
          </Link>
        </div>
        <p className="catalogo-legal">
          SocioPlus es una app independiente; no es oficial ni está afiliada a Costco
        </p>
      </div>
    );
  }

  const crumbs = ['Catálogo', ...path];

  return (
    <div className="catalogo">
      <Link className="catalogo-volver" to="/panel">
        ← Volver al panel
      </Link>
      <h1>Catálogo</h1>

      {!online && (
        <p className="catalogo-offline" role="status">
          Sin conexión. Mostrando los últimos datos guardados
        </p>
      )}
      {error && payload && (
        <Notice variant="error" role="alert">
          <strong>No pudimos cargar el catálogo</strong>
          <br />
          Revisa tu conexión e inténtalo de nuevo.{' '}
          <button type="button" className="btn-text" onClick={load}>
            Reintentar
          </button>
        </Notice>
      )}

      {/* Buscador: siempre visible; fijo bajo el encabezado de la app en móvil. */}
      <div className="catalogo-buscador-wrap">
        <div className="catalogo-buscador">
          <span className="catalogo-buscador-icono" aria-hidden="true">
            {ICON_SEARCH}
          </span>
          <label className="visually-hidden" htmlFor="catalogo-buscar">
            Buscar producto por nombre
          </label>
          <input
            id="catalogo-buscar"
            ref={searchInputRef}
            type="search"
            value={query}
            disabled={error}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar producto por nombre"
            autoComplete="off"
            aria-describedby={searching ? 'catalogo-buscar-ayuda' : undefined}
          />
          {query && (
            <button
              type="button"
              className="catalogo-buscador-limpiar"
              aria-label="Limpiar búsqueda"
              onClick={() => {
                setQuery('');
                searchInputRef.current?.focus();
              }}
            >
              ×
            </button>
          )}
        </div>
        {searching && (
          <p className="catalogo-buscar-chip" id="catalogo-buscar-ayuda">
            Buscando en todo el catálogo
          </p>
        )}
      </div>

      {/* Barra de herramientas: migas + conmutador de vista. */}
      <div className="catalogo-toolbar">
        {searching ? (
          <p className="catalogo-resultados-info" aria-live="polite">
            Resultados para ‘{debouncedQuery.trim()}’ · {searchResults.length}{' '}
            {searchResults.length === 1 ? 'producto' : 'productos'}
          </p>
        ) : (
          <nav className="catalogo-migas" aria-label="Migas de pan">
            {crumbs.length > 2 && (
              <button
                type="button"
                className="catalogo-miga catalogo-miga-elipsis"
                onClick={() => goToPath([])}
                aria-label="Ir al inicio del catálogo"
              >
                …
              </button>
            )}
            {crumbs.map((c, i) => {
              const isLast = i === crumbs.length - 1;
              const target = crumbs.slice(1, i + 1);
              const isMiddle = i > 0 && i < crumbs.length - 2 && crumbs.length > 2;
              return (
                <span key={c} className={isMiddle ? 'catalogo-miga-intermedia' : ''}>
                  {i > 0 && <span aria-hidden="true"> › </span>}
                  {isLast ? (
                    <span className="catalogo-miga-actual" aria-current="page">
                      {c}
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="catalogo-miga"
                      onClick={() => goToPath(target)}
                    >
                      {c}
                    </button>
                  )}
                </span>
              );
            })}
          </nav>
        )}
        <div className="catalogo-vistas" role="group" aria-label="Vista de resultados">
          <button
            type="button"
            className="catalogo-vista-btn"
            aria-pressed={view === 'lista'}
            aria-label="Vista de lista"
            onClick={() => changeView('lista')}
          >
            {ICON_LIST}
          </button>
          <button
            type="button"
            className="catalogo-vista-btn"
            aria-pressed={view === 'cuadricula'}
            aria-label="Vista de cuadrícula"
            onClick={() => changeView('cuadricula')}
          >
            {ICON_GRID}
          </button>
        </div>
      </div>

      <div className={`catalogo-layout${searching ? ' catalogo-buscando' : ''}${selectedProduct ? ' catalogo-con-ficha' : ''}`}>
        {/* Árbol de escritorio (≥1024). */}
        <aside className="catalogo-arbol-col" aria-label="Navegación por niveles">
          {loading ? (
            <div aria-busy="true">
              <span className="visually-hidden">Cargando tu catálogo</span>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="skeleton"
                  style={{ height: 44, marginBottom: 4, marginLeft: (i % 3) * 16 }}
                />
              ))}
            </div>
          ) : (
            <ul
              className="catalogo-arbol"
              role="tree"
              aria-label="Departamentos, categorías y marcas"
              onKeyDown={handleTreeKeyDown}
            >
              <li role="none">
                <button
                  type="button"
                  role="treeitem"
                  aria-selected={path.length === 0}
                  data-tree-key=""
                  tabIndex={treeFocusKey === '' || treeFocusKey === null ? 0 : -1}
                  className={`catalogo-arbol-fila${path.length === 0 ? ' catalogo-arbol-fila--seleccionada' : ''}`}
                  onClick={() => goToPath([])}
                  onFocus={() => setTreeFocusKey('')}
                >
                  <span className="arbol-nombre">Todos los departamentos</span>
                  <span className="arbol-monto">{formatMoney(hierarchy.reduce((s, d) => s + d.total, 0))}</span>
                </button>
              </li>
              {treeNodes.map((n) => (
                <li key={n.key} role="none">
                  <button
                    type="button"
                    role="treeitem"
                    aria-expanded={n.hasChildren ? n.expanded : undefined}
                    aria-selected={selectedKey === n.key}
                    data-tree-key={n.key}
                    tabIndex={treeFocusKey === n.key ? 0 : -1}
                    className={`catalogo-arbol-fila${selectedKey === n.key ? ' catalogo-arbol-fila--seleccionada' : ''}`}
                    style={{ paddingLeft: 12 + n.depth * 16 + (n.hasChildren ? 0 : 20) }}
                    onClick={() => selectTreeNode(n)}
                    onFocus={() => setTreeFocusKey(n.key)}
                  >
                    <span className="arbol-chevron" aria-hidden="true">
                      {n.hasChildren ? (n.expanded ? '▾' : '▸') : ''}
                    </span>
                    <span className="arbol-nombre">{n.name}</span>
                    <span className="arbol-monto">{formatMoney(n.total)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <div className="catalogo-contenido">
          {path.length >= 2 && !searching && (
            <button
              type="button"
              className="btn-text catalogo-subir"
              onClick={() => goToPath(path.slice(0, -1))}
            >
              ← Subir un nivel
            </button>
          )}

          {/* Mosaicos de los hijos del nodo actual (móvil y tablet). */}
          {loading ? (
            <div className="catalogo-mosaicos" aria-busy="true">
              <span className="visually-hidden">Cargando tu catálogo</span>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="skeleton" style={{ height: 88 }} />
              ))}
            </div>
          ) : (
            !searching &&
            children.length > 0 && (
              <>
                <div className="catalogo-mosaicos" key={path.join(' › ')}>
                  {visibleTiles.map((child) => {
                    const childPath = [...path, child.name];
                    const count = countUnder(childPath);
                    return (
                      <button
                        key={child.name}
                        type="button"
                        className="catalogo-mosaico"
                        onClick={() => goToPath(childPath)}
                      >
                        <span className="mosaico-nombre">{child.name}</span>
                        <span className="mosaico-meta">
                          {count} {count === 1 ? 'producto' : 'productos'}
                        </span>
                        <span className="mosaico-gasto">{formatMoney(child.total)}</span>
                      </button>
                    );
                  })}
                </div>
                {children.length > 6 && !showAllTiles && (
                  <button
                    type="button"
                    className="btn-secondary btn-block catalogo-ver-todas"
                    onClick={() => setShowAllTiles(true)}
                  >
                    Ver todas las categorías
                  </button>
                )}
              </>
            )
          )}

          {/* Resultados: productos del nodo o de la búsqueda. */}
          {loading ? (
            <div aria-busy="true">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="skeleton" style={{ height: 72, marginBottom: 8 }} />
              ))}
            </div>
          ) : searching && searchResults.length === 0 ? (
            <div className="card catalogo-sin-resultados">
              <h2>No encontramos productos con ‘{debouncedQuery.trim()}’</h2>
              <p>Revisa la ortografía o prueba con otra palabra</p>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setQuery('');
                  searchInputRef.current?.focus();
                }}
              >
                Limpiar búsqueda
              </button>
            </div>
          ) : shownProducts.length === 0 ? (
            <div className="card catalogo-sin-productos">
              <h2>Aún no hay productos en esta selección</h2>
              <p>Este nivel tiene gasto registrado, pero todavía no hay artículos conocidos.</p>
              {path.length > 0 && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => goToPath(path.slice(0, -1))}
                >
                  ← Subir un nivel
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="catalogo-resultados-barra">
                <p className="catalogo-resultados-cuenta">
                  {shownProducts.length} {shownProducts.length === 1 ? 'producto' : 'productos'}
                </p>
                <label className="catalogo-ordenar">
                  <span>Ordenar</span>
                  <select value={sort} onChange={(e) => setSort(e.target.value)}>
                    <option value="recientes">Más recientes</option>
                    <option value="nombre">Nombre (A–Z)</option>
                    <option value="precio">Precio (mayor a menor)</option>
                  </select>
                </label>
              </div>

              {view === 'lista' ? (
                <ul className="catalogo-lista">
                  {visibleProducts.map((p) => (
                    <li key={p.codigo}>
                      <button
                        type="button"
                        className="catalogo-fila"
                        onClick={() => openProduct(p.codigo)}
                        aria-label={`${p.descripcion}, ${formatMoney(p.lastPrice)}`}
                      >
                        <span className="catalogo-monograma" aria-hidden="true">
                          {monogram(p.marca, p.descripcion)}
                        </span>
                        <span className="catalogo-fila-texto">
                          <span className="catalogo-fila-nombre">
                            <Highlighted text={p.descripcion} query={searching ? debouncedQuery.trim() : ''} />
                          </span>
                          <span className="catalogo-fila-ruta">
                            {p.departamento} › {p.categoria} · {p.marca}
                          </span>
                        </span>
                        <span className="catalogo-fila-precio money">{formatMoney(p.lastPrice)}</span>
                        <span className="catalogo-fila-chevron" aria-hidden="true">
                          ›
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <ul className="catalogo-cuadricula">
                  {visibleProducts.map((p) => (
                    <li key={p.codigo}>
                      <button
                        type="button"
                        className="catalogo-tarjeta"
                        onClick={() => openProduct(p.codigo)}
                        aria-label={`${p.descripcion}, ${formatMoney(p.lastPrice)}`}
                      >
                        <span className="catalogo-tarjeta-bloque" aria-hidden="true">
                          <span className="catalogo-monograma catalogo-monograma--tarjeta">
                            {monogram(p.marca, p.descripcion)}
                          </span>
                        </span>
                        <span className="catalogo-tarjeta-cuerpo">
                          <span className="catalogo-tarjeta-nombre">
                            <Highlighted text={p.descripcion} query={searching ? debouncedQuery.trim() : ''} />
                          </span>
                          <span className="catalogo-tarjeta-marca">{p.marca}</span>
                          <span className="catalogo-tarjeta-precio money">
                            {formatMoney(p.lastPrice)}
                          </span>
                          <span className="catalogo-tarjeta-tickets">
                            En {p.ticketCount} {p.ticketCount === 1 ? 'ticket' : 'tickets'}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {shownProducts.length > visibleCount && (
                <button
                  type="button"
                  className="btn-secondary btn-block catalogo-mostrar-mas"
                  onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                >
                  Mostrar más
                </button>
              )}
            </>
          )}
        </div>

        {/* Ficha de producto. */}
        {selectedProduct && (
          <ProductSheet
            product={selectedProduct}
            onClose={closeProduct}
            onNavigateLevel={(nextPath) => goToPath(nextPath)}
          />
        )}
      </div>

      <p className="catalogo-legal">
        SocioPlus es una app independiente; no es oficial ni está afiliada a Costco
      </p>
    </div>
  );
}
