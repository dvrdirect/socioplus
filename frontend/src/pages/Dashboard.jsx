import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  buildDashboardPayload,
  fetchDashboardTickets,
  formatDateShort,
  formatMoney,
  MEMBERSHIP
} from '../dashboardPayload.js';
import RewardCard from '../components/RewardCard.jsx';
import ProgressBar from '../components/ProgressBar.jsx';
import MilestoneIcon from '../components/MilestoneIcon.jsx';
import DonutChart from '../components/DonutChart.jsx';
import FilterBar from '../components/FilterBar.jsx';
import './panel.css';

const DEMO_ENABLED = import.meta.env.VITE_DEMO_MODE === 'true';

/* Fecha "DD/MM/YYYY" del payload -> Date local (sin hora). */
function parseDMY(s) {
  if (!s) return null;
  const [d, m, y] = String(s).split('/').map(Number);
  if (!d || !m || !y) return null;
  return new Date(y, m - 1, d);
}

/* Fecha "YYYY-MM-DD" de los inputs/URL -> Date local (sin hora). */
function parseISODate(s) {
  if (!s) return null;
  const [y, m, d] = String(s).split('-').map(Number);
  if (!d || !m || !y) return null;
  return new Date(y, m - 1, d);
}

function startOfDay(d) {
  const c = new Date(d);
  c.setHours(0, 0, 0, 0);
  return c;
}

const money0 = (n) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0
  }).format(n || 0);

/* "13,089 pesos con 00 centavos" para el aria-label completo de cada KPI. */
function moneyWords(n) {
  const abs = Math.abs(n || 0);
  const entero = Math.floor(abs);
  const cents = Math.round((abs - entero) * 100);
  return `${entero.toLocaleString('es-MX')} pesos con ${String(cents).padStart(2, '0')} centavos`;
}

function safeBuild(tickets) {
  try {
    return buildDashboardPayload(tickets);
  } catch {
    return null;
  }
}

function filtersFromParams(params) {
  return {
    period: params.get('periodo') || 'periodo',
    from: params.get('desde') || '',
    to: params.get('hasta') || '',
    departamento: params.get('dep') || '',
    categoria: params.get('cat') || '',
    marca: params.get('marca') || ''
  };
}

function filtersToParams(f) {
  const p = {};
  if (f.period && f.period !== 'periodo') p.periodo = f.period;
  if (f.period === 'custom') {
    if (f.from) p.desde = f.from;
    if (f.to) p.hasta = f.to;
  }
  if (f.departamento) p.dep = f.departamento;
  if (f.categoria) p.cat = f.categoria;
  if (f.marca) p.marca = f.marca;
  return p;
}

const ICON_TOTAL = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M3 9l1.5-5h15L21 9M3 9v11h18V9M3 9h18M9 20v-6h6v6" />
  </svg>
);

const ICON_REWARD = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v10M15.5 9.5c-.8-1-2-1.5-3.5-1.5-2 0-3.5 1-3.5 2.5s1.3 2.3 3.5 2.5c2.2.2 3.5 1 3.5 2.5s-1.5 2.5-3.5 2.5c-1.5 0-2.7-.5-3.5-1.5" />
  </svg>
);

const ICON_TARGET = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="1" fill="currentColor" />
  </svg>
);

export default function Dashboard() {
  const [tickets, setTickets] = useState(null); // null = cargando
  const [loadError, setLoadError] = useState(false);
  const [online, setOnline] = useState(
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [searchParams, setSearchParams] = useSearchParams();
  const [sort, setSort] = useState({ key: null, dir: 'asc' });
  const [visibleCount, setVisibleCount] = useState(20);
  const [showToast, setShowToast] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const commitTimer = useRef(null);

  const filters = useMemo(() => filtersFromParams(searchParams), [searchParams]);

  /* Toast conservado del panel anterior: llega desde /tickets al
     registrar un ticket. */
  useEffect(() => {
    if (location.state && location.state.ticketAdded) {
      setShowToast(true);
      const t = setTimeout(() => setShowToast(false), 4000);
      navigate(location.pathname, { replace: true, state: {} });
      return () => clearTimeout(t);
    }
  }, [location, navigate]);

  const load = useCallback(() => {
    setLoadError(false);
    fetchDashboardTickets()
      .then((t) => setTickets(Array.isArray(t) ? t : []))
      .catch(() => setLoadError(true));
  }, []);

  useEffect(load, [load]);

  useEffect(() => {
    function onOnline() {
      setOnline(true);
    }
    function onOffline() {
      setOnline(false);
    }
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(
    () => () => {
      if (commitTimer.current) clearTimeout(commitTimer.current);
    },
    []
  );

  /* Los filtros se aplican sobre los tickets locales y recalculan los
     agregados: se filtran los artículos por categoría (un ticket se
     conserva con solo sus artículos coincidentes) y los tickets por
     fecha; el payload se reconstruye con el subconjunto resultante. */
  const filteredTickets = useMemo(() => {
    if (!tickets) return null;
    const now = startOfDay(new Date());
    let from = null;
    let to = null;
    if (filters.period === 'mes') {
      from = new Date(now.getFullYear(), now.getMonth(), 1);
    } else if (filters.period === '30dias') {
      from = new Date(now);
      from.setDate(from.getDate() - 30);
    } else if (filters.period === 'anio') {
      from = new Date(now.getFullYear(), 0, 1);
    } else if (filters.period === 'custom') {
      from = parseISODate(filters.from);
      to = parseISODate(filters.to);
    }
    const catActive =
      Boolean(filters.departamento) ||
      Boolean(filters.categoria) ||
      Boolean(filters.marca);
    return tickets
      .filter((t) => {
        const d = parseDMY(t.fecha);
        if (!d) return true;
        const day = startOfDay(d);
        if (from && day < startOfDay(from)) return false;
        if (to && day > startOfDay(to)) return false;
        return true;
      })
      .map((t) => {
        if (!catActive) return t;
        const articulos = (t.articulos || []).filter((a) => {
          const c = a.categoria || {};
          if (filters.departamento && c.departamento !== filters.departamento)
            return false;
          if (filters.categoria && c.categoria !== filters.categoria) return false;
          if (filters.marca && c.marca !== filters.marca) return false;
          return true;
        });
        return { ...t, articulos };
      })
      .filter((t) => !catActive || (t.articulos || []).length > 0);
  }, [tickets, filters]);

  /* Payload sin filtros: alimenta las opciones de la cascada de
     categorías (que no deben desaparecer al filtrar). */
  const fullPayload = useMemo(
    () => (tickets && tickets.length > 0 ? safeBuild(tickets) : null),
    [tickets]
  );

  const payload = useMemo(() => {
    if (!filteredTickets || filteredTickets.length === 0) return null;
    return safeBuild(filteredTickets);
  }, [filteredTickets]);

  /* Sin tickets, el payload se construye con la lista vacía para que los
     KPIs muestren lo que entregue la API (o "—" si no llega nada). */
  const emptyPayload = useMemo(
    () => (tickets && tickets.length === 0 ? safeBuild([]) : null),
    [tickets]
  );

  const isEmpty = tickets !== null && tickets.length === 0;
  const noResults =
    tickets !== null &&
    tickets.length > 0 &&
    filteredTickets !== null &&
    filteredTickets.length === 0;

  const kpiPayload = payload || emptyPayload;
  const memb = kpiPayload ? kpiPayload.membresia_y_cashback : null;
  const totalSinIva =
    memb && typeof memb.compras_totales_sin_iva === 'number'
      ? memb.compras_totales_sin_iva
      : null;
  const cashback =
    memb && typeof memb.cashback_generado === 'number'
      ? memb.cashback_generado
      : null;
  const remanente =
    memb && typeof memb.remanente_para_recuperar_membresia === 'number'
      ? memb.remanente_para_recuperar_membresia
      : null;
  const progreso =
    memb && typeof memb.progreso_reembolso_ejecutiva_porcentaje === 'number'
      ? memb.progreso_reembolso_ejecutiva_porcentaje
      : null;

  const ticket = payload ? payload.resumen_ticket : null;
  const hierarchy =
    (payload && payload.gastos_por_categoria_jerarquica) ||
    (fullPayload && fullPayload.gastos_por_categoria_jerarquica) ||
    [];

  /* Filtros -> URL con debounce de 300 ms (escritorio). */
  function handleFiltersChange(next) {
    if (commitTimer.current) clearTimeout(commitTimer.current);
    commitTimer.current = setTimeout(() => {
      setSearchParams(filtersToParams(next), { replace: true });
    }, 300);
  }

  function clearFilters() {
    if (commitTimer.current) clearTimeout(commitTimer.current);
    setSearchParams({}, { replace: true });
    setVisibleCount(20);
  }

  function openCatalog(path) {
    const p = new URLSearchParams();
    if (path && path[0]) p.set('dep', path[0]);
    if (path && path[1]) p.set('cat', path[1]);
    if (path && path[2]) p.set('marca', path[2]);
    const qs = p.toString();
    navigate(qs ? `/panel/catalogo?${qs}` : '/panel/catalogo');
  }

  function openProduct(a) {
    navigate(`/panel/catalogo?producto=${encodeURIComponent(a.codigo)}`, {
      state: { codigo: a.codigo, descripcion: a.descripcion }
    });
  }

  /* Ordenamiento de la tabla: asc -> desc -> orden original del ticket. */
  function cycleSort(key) {
    setSort((s) => {
      if (s.key !== key) return { key, dir: 'asc' };
      if (s.dir === 'asc') return { key, dir: 'desc' };
      return { key: null, dir: 'asc' };
    });
  }

  const articles = useMemo(() => {
    const list = (ticket && ticket.articulos ? ticket.articulos : []).map(
      (a, i) => ({ ...a, _i: i })
    );
    if (!sort.key) return list;
    const dir = sort.dir === 'desc' ? -1 : 1;
    return [...list].sort((a, b) => {
      if (sort.key === 'descripcion') {
        return (
          dir *
          String(a.descripcion || '').localeCompare(
            String(b.descripcion || ''),
            'es'
          )
        );
      }
      return dir * ((a[sort.key] || 0) - (b[sort.key] || 0));
    });
  }, [ticket, sort]);

  function mobileSortValue() {
    if (!sort.key) return 'original';
    return `${sort.key}-${sort.dir}`;
  }

  function handleMobileSort(value) {
    if (value === 'original') {
      setSort({ key: null, dir: 'asc' });
      return;
    }
    const [key, dir] = value.split('-');
    setSort({ key, dir });
  }

  const visibleArticles = articles.slice(0, visibleCount);
  const isDemo =
    DEMO_ENABLED &&
    typeof window !== 'undefined' &&
    window.localStorage.getItem('demo') === '1';

  const recovered = remanente !== null && remanente <= 0;
  const extraCost =
    (memb && memb.costo_extra_ejecutiva) || MEMBERSHIP.extraCost;
  const annualCap =
    (memb && memb.meta_reembolso_anual) || MEMBERSHIP.annualCap;
  const cashbackValue = cashback !== null ? cashback : 0;
  const progresoValue = progreso !== null ? progreso : 0;

  const milestones = [
    {
      value: 0,
      label: '$0',
      title: 'Inicio',
      achieved: true,
      status: 'Punto de partida'
    },
    {
      value: 50,
      label: money0(extraCost),
      title: 'Membresía recuperada',
      achieved: cashbackValue >= extraCost,
      status:
        cashbackValue >= extraCost
          ? 'Recuperada'
          : `Faltan ${formatMoney(extraCost - cashbackValue)}`
    },
    {
      value: 100,
      label: money0(annualCap),
      title: 'Tope anual',
      achieved: cashbackValue >= annualCap,
      status:
        cashbackValue >= annualCap
          ? 'Alcanzado'
          : `Faltan ${formatMoney(annualCap - cashbackValue)}`
    }
  ];

  /* ---------- Cargando ---------- */
  if (tickets === null && !loadError) {
    return (
      <div className="panel" aria-busy="true">
        <p className="visually-hidden">Cargando tu panel</p>
        <h1 className="panel-title">Mi panel</h1>
        <div className="panel-skeleton-kpis" aria-hidden="true">
          <div className="panel-skeleton panel-skeleton-kpi" />
          <div className="panel-skeleton panel-skeleton-kpi" />
          <div className="panel-skeleton panel-skeleton-kpi" />
        </div>
        <div className="panel-skeleton panel-skeleton-dark" aria-hidden="true" />
        <div className="panel-skeleton-donut" aria-hidden="true">
          <div className="panel-skeleton panel-skeleton-circle" />
          <div className="panel-skeleton-rows">
            <div className="panel-skeleton panel-skeleton-row" />
            <div className="panel-skeleton panel-skeleton-row" />
            <div className="panel-skeleton panel-skeleton-row" />
            <div className="panel-skeleton panel-skeleton-row" />
          </div>
        </div>
        <div className="panel-skeleton-table" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="panel-skeleton panel-skeleton-row" />
          ))}
        </div>
      </div>
    );
  }

  /* ---------- Error sin datos ---------- */
  if (loadError && tickets === null) {
    return (
      <div className="panel">
        <h1 className="panel-title">Mi panel</h1>
        <div className="panel-error" role="alert">
          <h2>No pudimos cargar tu panel</h2>
          <p>Revisa tu conexión e inténtalo de nuevo.</p>
          <button
            type="button"
            className="panel-btn panel-btn-primary"
            onClick={load}
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="panel">
      <header className="panel-header">
        <div>
          <h1 className="panel-title">Mi panel</h1>
          <p className="panel-subtitle">
            {ticket
              ? `Último ticket: ${formatDateShort(ticket.fecha)}`
              : 'Aún no tienes tickets registrados'}
          </p>
        </div>
        <Link
          className="panel-btn panel-btn-secondary panel-catalog-btn"
          to="/panel/catalogo"
        >
          Ver catálogo
        </Link>
      </header>

      {showToast && (
        <div className="toast" role="status">
          Ticket agregado.
        </div>
      )}

      {!online && tickets && (
        <p className="panel-offline" role="status">
          Sin conexión. Mostrando los últimos datos guardados
        </p>
      )}

      {loadError && tickets && (
        <div className="panel-error" role="alert">
          <h2>No pudimos cargar tu panel</h2>
          <p>Revisa tu conexión e inténtalo de nuevo.</p>
          <button
            type="button"
            className="panel-btn panel-btn-primary"
            onClick={load}
          >
            Reintentar
          </button>
        </div>
      )}

      {!isEmpty && (
        <FilterBar
          value={filters}
          onChange={handleFiltersChange}
          hierarchy={
            (fullPayload && fullPayload.gastos_por_categoria_jerarquica) || []
          }
        />
      )}

      {/* ---------- KPIs ---------- */}
      <section className="panel-kpis" aria-label="Resumen de tu membresía">
        <div className="panel-kpi">
          <span className="panel-kpi-icon" aria-hidden="true">
            {ICON_TOTAL}
          </span>
          <p className="panel-kpi-label">Compras totales sin IVA</p>
          <p
            className="panel-kpi-value money"
            aria-label={
              totalSinIva !== null
                ? `Compras totales sin IVA: ${moneyWords(totalSinIva)}`
                : 'Compras totales sin IVA: sin datos'
            }
          >
            {totalSinIva !== null ? formatMoney(totalSinIva) : '—'}
          </p>
          <p className="panel-kpi-support">
            Base sobre la que se calcula tu recompensa
          </p>
        </div>

        <div className="panel-kpi panel-kpi--reward">
          <span className="panel-kpi-icon" aria-hidden="true">
            {ICON_REWARD}
          </span>
          <p className="panel-kpi-label">Cashback generado</p>
          <p
            className="panel-kpi-value money"
            aria-label={
              cashback !== null
                ? `Cashback generado: ${moneyWords(cashback)}`
                : 'Cashback generado: sin datos'
            }
          >
            {cashback !== null ? formatMoney(cashback) : '—'}
          </p>
          <p className="panel-kpi-support">Tu recompensa acumulada</p>
        </div>

        <div className="panel-kpi">
          <span className="panel-kpi-icon" aria-hidden="true">
            {ICON_TARGET}
          </span>
          <p className="panel-kpi-label">Remanente para recuperar tu membresía</p>
          <p
            className={`panel-kpi-value money${
              recovered ? ' panel-kpi-value--done' : ''
            }`}
            aria-label={
              remanente !== null
                ? recovered
                  ? 'Remanente para recuperar tu membresía: 0 pesos. Tu membresía ya se pagó sola.'
                  : `Remanente para recuperar tu membresía: ${moneyWords(remanente)}`
                : 'Remanente para recuperar tu membresía: sin datos'
            }
          >
            {recovered ? (
              <>
                <span aria-hidden="true">✓ </span>
                {formatMoney(0)}
              </>
            ) : remanente !== null ? (
              formatMoney(remanente)
            ) : (
              '—'
            )}
          </p>
          <p className="panel-kpi-support">
            {recovered
              ? '¡Tu membresía ya se pagó sola!'
              : 'Lo que falta para que tu membresía Ejecutiva se pague sola'}
          </p>
        </div>
      </section>

      {/* ---------- Tu membresía Ejecutiva ---------- */}
      <section className="panel-dark" aria-labelledby="panel-membresia-title">
        <h2 id="panel-membresia-title" className="panel-dark-title">
          Tu membresía Ejecutiva
        </h2>
        <div className="panel-dark-grid">
          {/* RewardCard en variante "panel": sin mini barra ni lista de
              hitos (la única barra es la ProgressBar en tono dark de la
              columna derecha) y sin el subtítulo "de $1,200 para la
              membresía". La variante por omisión (landing) no cambia. */}
          <RewardCard
            variant="panel"
            reward={cashbackValue}
            chip={isDemo ? 'Ejemplo ilustrativo' : undefined}
          />
          <div className="panel-progress">
            <p className="panel-progress-support">
              {!kpiPayload
                ? noResults
                  ? 'No hay datos con estos filtros'
                  : 'Aún no tienes tickets registrados'
                : recovered
                  ? '¡Tu membresía Ejecutiva ya se pagó sola!'
                  : remanente !== null
                    ? `Te faltan ${formatMoney(remanente)} para recuperar tu membresía Ejecutiva`
                    : 'Aún no tienes tickets registrados'}
            </p>
            <ProgressBar
              tone="dark"
              value={progresoValue}
              max={100}
              label="Progreso de tu reembolso anual"
              valuetext={
                remanente !== null
                  ? `${progresoValue.toFixed(2)}% de tu reembolso anual máximo; te faltan ${formatMoney(
                      Math.max(0, remanente)
                    )} para recuperar tu membresía`
                  : `${progresoValue.toFixed(2)}% de tu reembolso anual máximo`
              }
              bubbleText={`${progresoValue.toFixed(2)}%`}
              nodes={milestones.map((m) => ({
                value: m.value,
                achieved: m.achieved,
                label: m.label
              }))}
            />
            <ul className="milestones milestones--hero">
              {milestones.map((m) => (
                <li key={m.value} className="milestone">
                  <span
                    className={`milestone-icon ${
                      m.achieved ? 'milestone-icon--done' : 'milestone-icon--todo'
                    }`}
                    aria-hidden="true"
                  >
                    <MilestoneIcon achieved={m.achieved} />
                  </span>
                  <div>
                    <p className="milestone-title">{m.title}</p>
                    <p className="milestone-status">{m.status}</p>
                  </div>
                  <span
                    className={`milestone-amount money ${
                      m.achieved ? 'milestone-amount--done' : ''
                    }`}
                  >
                    {m.label}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {isEmpty ? (
        /* ---------- Vacío: sin tickets ---------- */
        <section className="card panel-card panel-empty">
          <p className="panel-empty-illustration" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M3 9l1.5-5h15L21 9M3 9v11h18V9M3 9h18M9 20v-6h6v6" />
            </svg>
          </p>
          <h2>Aún no tienes tickets registrados</h2>
          <p>
            Registra tu primer ticket para ver cuánto llevas de cashback y qué
            tan cerca está tu membresía de pagarse sola.
          </p>
          <Link className="panel-btn panel-btn-primary" to="/tickets">
            Registrar un ticket
          </Link>
        </section>
      ) : (
        <>
          {/* ---------- ¿En qué gastas? ---------- */}
          <section className="card panel-card" aria-labelledby="panel-gastos-title">
            <h2 id="panel-gastos-title">¿En qué gastas?</h2>
            {noResults ? (
              <div className="panel-nodata">
                <p>No hay datos con estos filtros</p>
                <button
                  type="button"
                  className="panel-btn-text"
                  onClick={clearFilters}
                >
                  Limpiar filtros
                </button>
              </div>
            ) : hierarchy.length > 0 ? (
              <DonutChart
                hierarchy={hierarchy}
                total={totalSinIva !== null ? totalSinIva : 0}
                onOpenCatalog={openCatalog}
              />
            ) : (
              <p className="panel-nodata-text">
                Sin gasto registrado en esta selección
              </p>
            )}
          </section>

          {/* ---------- Último ticket ---------- */}
          <section className="card panel-card" aria-labelledby="panel-ticket-title">
            <div className="panel-ticket-head">
              <h2 id="panel-ticket-title">Último ticket</h2>
              {ticket && (
                <p className="panel-ticket-meta">
                  Ticket #{ticket.ticket_id} · {formatDateShort(ticket.fecha)}
                </p>
              )}
            </div>
            {noResults ? (
              <div className="panel-nodata">
                <p>No hay datos con estos filtros</p>
                <button
                  type="button"
                  className="panel-btn-text"
                  onClick={clearFilters}
                >
                  Limpiar filtros
                </button>
              </div>
            ) : ticket ? (
              <>
                <div className="panel-mobile-sort">
                  <label htmlFor="panel-ordenar">Ordenar por</label>
                  <select
                    id="panel-ordenar"
                    value={mobileSortValue()}
                    onChange={(e) => handleMobileSort(e.target.value)}
                  >
                    <option value="original">Orden del ticket</option>
                    <option value="descripcion-asc">Descripción (A–Z)</option>
                    <option value="descripcion-desc">Descripción (Z–A)</option>
                    <option value="precio_unitario-asc">
                      Precio (menor a mayor)
                    </option>
                    <option value="precio_unitario-desc">
                      Precio (mayor a menor)
                    </option>
                    <option value="importe-desc">Importe (mayor a menor)</option>
                    <option value="importe-asc">Importe (menor a mayor)</option>
                  </select>
                </div>

                <div className="panel-table-wrap">
                  <table className="panel-table">
                    <colgroup>
                      <col className="col-codigo" />
                      <col className="col-descripcion" />
                      <col className="col-cantidad" />
                      <col className="col-precio" />
                      <col className="col-importe" />
                      <col className="col-categoria" />
                    </colgroup>
                    <thead>
                      <tr>
                        <th scope="col">Código</th>
                        <th
                          scope="col"
                          aria-sort={
                            sort.key === 'descripcion'
                              ? sort.dir === 'asc'
                                ? 'ascending'
                                : 'descending'
                              : 'none'
                          }
                        >
                          <button
                            type="button"
                            className="panel-sort"
                            onClick={() => cycleSort('descripcion')}
                            aria-label="Ordenar por descripción"
                          >
                            Descripción
                            {sort.key === 'descripcion' &&
                              (sort.dir === 'asc' ? ' ↑' : ' ↓')}
                          </button>
                        </th>
                        <th
                          scope="col"
                          className="num"
                          aria-sort={
                            sort.key === 'cantidad'
                              ? sort.dir === 'asc'
                                ? 'ascending'
                                : 'descending'
                              : 'none'
                          }
                        >
                          <button
                            type="button"
                            className="panel-sort num"
                            onClick={() => cycleSort('cantidad')}
                            aria-label="Ordenar por cantidad"
                          >
                            Cantidad
                            {sort.key === 'cantidad' &&
                              (sort.dir === 'asc' ? ' ↑' : ' ↓')}
                          </button>
                        </th>
                        <th
                          scope="col"
                          className="num"
                          aria-sort={
                            sort.key === 'precio_unitario'
                              ? sort.dir === 'asc'
                                ? 'ascending'
                                : 'descending'
                              : 'none'
                          }
                        >
                          <button
                            type="button"
                            className="panel-sort num"
                            onClick={() => cycleSort('precio_unitario')}
                            aria-label="Ordenar por precio unitario"
                          >
                            Precio unitario
                            {sort.key === 'precio_unitario' &&
                              (sort.dir === 'asc' ? ' ↑' : ' ↓')}
                          </button>
                        </th>
                        <th
                          scope="col"
                          className="num"
                          aria-sort={
                            sort.key === 'importe'
                              ? sort.dir === 'asc'
                                ? 'ascending'
                                : 'descending'
                              : 'none'
                          }
                        >
                          <button
                            type="button"
                            className="panel-sort num"
                            onClick={() => cycleSort('importe')}
                            aria-label="Ordenar por importe"
                          >
                            Importe
                            {sort.key === 'importe' &&
                              (sort.dir === 'asc' ? ' ↑' : ' ↓')}
                          </button>
                        </th>
                        <th scope="col">Categoría</th>
                      </tr>
                    </thead>
                    <tbody>
                      {articles.map((a) => (
                        <tr
                          key={`${a.codigo}-${a._i}`}
                          tabIndex={0}
                          onClick={() => openProduct(a)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              openProduct(a);
                            }
                          }}
                        >
                          <td>{a.codigo}</td>
                          <td>
                            <span className="panel-table-desc">
                              {a.descripcion}
                            </span>
                          </td>
                          <td className="num">{a.cantidad}</td>
                          <td className="num money">
                            {formatMoney(a.precio_unitario)}
                          </td>
                          <td className="num money">{formatMoney(a.importe)}</td>
                          <td>
                            <span className="panel-table-cat-line1">
                              {(a.categoria && a.categoria.departamento) || '—'}
                              {' › '}
                              {(a.categoria && a.categoria.categoria) || '—'}
                            </span>
                            <span className="panel-table-cat-line2">
                              {(a.categoria && a.categoria.marca) || ''}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={4} className="panel-total-label">
                          Subtotal
                        </td>
                        <td colSpan={2} className="panel-total-value money">
                          {formatMoney(ticket.subtotal)}
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={4} className="panel-total-label">
                          IVA
                        </td>
                        <td colSpan={2} className="panel-total-value money">
                          {formatMoney(ticket.iva)}
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={4} className="panel-total-label">
                          Total
                        </td>
                        <td colSpan={2} className="panel-total-value money">
                          {formatMoney(ticket.total)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                  <p className="panel-table-footnote">Importes en MXN</p>
                </div>

                <ul className="panel-ticket-cards">
                  {visibleArticles.map((a) => (
                    <li key={`${a.codigo}-${a._i}`}>
                      <button
                        type="button"
                        className="panel-ticket-card"
                        onClick={() => openProduct(a)}
                      >
                        <span className="panel-ticket-card-desc">
                          {a.descripcion}
                        </span>
                        <span className="panel-ticket-card-route">
                          {(a.categoria && a.categoria.departamento) || '—'}
                          {' › '}
                          {(a.categoria && a.categoria.categoria) || '—'}
                          {a.categoria && a.categoria.marca
                            ? ` · ${a.categoria.marca}`
                            : ''}
                        </span>
                        <span className="panel-ticket-card-code">
                          Código {a.codigo}
                        </span>
                        <span className="panel-ticket-card-grid">
                          <span className="panel-ticket-card-cell">
                            <span className="panel-ticket-card-label">Cant.</span>
                            <span className="panel-ticket-card-value">
                              {a.cantidad}
                            </span>
                          </span>
                          <span className="panel-ticket-card-cell">
                            <span className="panel-ticket-card-label">
                              P. unitario
                            </span>
                            <span className="panel-ticket-card-value money">
                              {formatMoney(a.precio_unitario)}
                            </span>
                          </span>
                          <span className="panel-ticket-card-cell">
                            <span className="panel-ticket-card-label">Importe</span>
                            <span className="panel-ticket-card-value panel-ticket-card-value--strong money">
                              {formatMoney(a.importe)}
                            </span>
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>

                {articles.length > 20 && visibleCount < articles.length && (
                  <button
                    type="button"
                    className="panel-btn panel-btn-secondary panel-show-more"
                    onClick={() => setVisibleCount(articles.length)}
                  >
                    Mostrar más
                  </button>
                )}

                <div className="panel-ticket-totals-mobile">
                  <div className="panel-total-row">
                    <span>Subtotal</span>
                    <span className="money">{formatMoney(ticket.subtotal)}</span>
                  </div>
                  <div className="panel-total-row">
                    <span>IVA</span>
                    <span className="money">{formatMoney(ticket.iva)}</span>
                  </div>
                  <div className="panel-total-row panel-total-row--grand">
                    <span>Total</span>
                    <span className="money">{formatMoney(ticket.total)}</span>
                  </div>
                  <p className="panel-table-footnote">Importes en MXN</p>
                </div>
              </>
            ) : null}
          </section>
        </>
      )}

      <p className="panel-legal">
        SocioPlus es una app independiente; no es oficial ni está afiliada a
        Costco
      </p>
    </div>
  );
}
