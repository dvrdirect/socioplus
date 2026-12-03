import { useEffect, useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import {
  DONUT_COLORS_DARK,
  DONUT_COLORS_LIGHT,
  OTHER_COLOR_DARK,
  OTHER_COLOR_LIGHT,
  SURFACE_COLOR_DARK,
  SURFACE_COLOR_LIGHT,
  formatMoney
} from '../dashboardPayload.js';
import { getResolvedTheme } from '../theme.js';

/* Dona jerárquica de gastos (spec §1.7): 3 niveles (departamento →
   categoría → marca), máximo 4 segmentos + "Otros" (agrupa lo que es
   menor al 3% del total del nivel y, si hay más de 4 categorías, las
   restantes más allá de las 4 mayores; "Otros" no es navegable). El
   rojo de recompensa no se usa en la gráfica. La leyenda es la
   alternativa equivalente: misma información y mismas acciones que
   los segmentos. Props: hierarchy (gastos_por_categoria_jerarquica
   del payload), total (total del nivel raíz, para el aria-label) y
   onOpenCatalog (path de nombres -> abre el catálogo en ese nivel). */

/* Tema resuelto ('light' | 'dark') para elegir la rampa de la dona y
   el trazo entre segmentos. Fuente principal: getResolvedTheme() de
   ../theme.js (equipo de temas). Respaldo: matchMedia
   prefers-color-scheme. Se reacciona al CustomEvent 'socioplus-theme'
   de window y al cambio de matchMedia. */
function useResolvedTheme() {
  const [theme, setTheme] = useState(() => {
    try {
      const t = getResolvedTheme();
      if (t === 'light' || t === 'dark') return t;
    } catch {
      /* theme.js aún no cargado: se resuelve por matchMedia abajo. */
    }
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
    }
    return 'light';
  });

  useEffect(() => {
    function resolveFromEvent(e) {
      const detail = e && e.detail;
      const next =
        detail === 'light' || detail === 'dark'
          ? detail
          : detail && (detail.theme === 'light' || detail.theme === 'dark')
            ? detail.theme
            : null;
      if (next) {
        setTheme(next);
        return;
      }
      try {
        const t = getResolvedTheme();
        if (t === 'light' || t === 'dark') setTheme(t);
      } catch {
        /* Sin theme.js, el respaldo matchMedia sigue vigente. */
      }
    }
    function resolveFromMedia(e) {
      setTheme(e.matches ? 'dark' : 'light');
    }
    window.addEventListener('socioplus-theme', resolveFromEvent);
    const mq =
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)');
    if (mq) {
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', resolveFromMedia);
      } else if (typeof mq.addListener === 'function') {
        mq.addListener(resolveFromMedia);
      }
    }
    /* Sincroniza una vez al montar por si el tema cambió antes de la
       suscripción. */
    resolveFromEvent(null);
    return () => {
      window.removeEventListener('socioplus-theme', resolveFromEvent);
      if (mq) {
        if (typeof mq.removeEventListener === 'function') {
          mq.removeEventListener('change', resolveFromMedia);
        } else if (typeof mq.removeListener === 'function') {
          mq.removeListener(resolveFromMedia);
        }
      }
    };
  }, []);

  return theme;
}

function normalize(hierarchy) {
  return (hierarchy || []).map((d) => ({
    name: d.departamento,
    total: d.total || 0,
    children: (d.categorias || []).map((c) => ({
      name: c.categoria,
      total: c.total || 0,
      children: (c.marcas || []).map((m) => ({
        name: m.marca,
        total: m.total || 0,
        children: []
      }))
    }))
  }));
}

/* Segmentos por orden descendente de monto; lo que no cabe en los 4
   primeros o es menor al 3% del total del nivel va a "Otros". El nodo
   de mayor monto siempre se conserva aunque sea menor al 3%. */
function groupSegments(nodes, total) {
  const sorted = [...nodes]
    .filter((n) => (n.total || 0) > 0)
    .sort((a, b) => b.total - a.total);
  const kept = [];
  let otherTotal = 0;
  for (const n of sorted) {
    if ((kept.length < 4 && total > 0 && n.total / total >= 0.03) || kept.length === 0) {
      kept.push(n);
    } else {
      otherTotal += n.total;
    }
  }
  if (otherTotal > 0) {
    kept.push({ name: 'Otros', total: otherTotal, other: true, children: [] });
  }
  return kept;
}

function DonutTooltip({ active, payload, levelTotal }) {
  if (!active || !payload || payload.length === 0) return null;
  const d = payload[0].payload;
  const pct = levelTotal > 0 ? (d.total / levelTotal) * 100 : 0;
  return (
    <div className="panel-donut-tooltip">
      <p className="panel-donut-tooltip-name">{d.name}</p>
      <p className="panel-donut-tooltip-value">
        {formatMoney(d.total)} · {pct.toFixed(1)}%
      </p>
    </div>
  );
}

export default function DonutChart({ hierarchy, total, onOpenCatalog }) {
  const tree = useMemo(() => normalize(hierarchy), [hierarchy]);
  const [path, setPath] = useState([]);
  const [activeIndex, setActiveIndex] = useState(null);
  const [selected, setSelected] = useState(null);

  /* Rampa y trazo según el tema resuelto (punto 1). */
  const theme = useResolvedTheme();
  const isDark = theme === 'dark';
  const donutColors = isDark ? DONUT_COLORS_DARK : DONUT_COLORS_LIGHT;
  const otherColor = isDark ? OTHER_COLOR_DARK : OTHER_COLOR_LIGHT;
  const surfaceColor = isDark ? SURFACE_COLOR_DARK : SURFACE_COLOR_LIGHT;

  /* Si cambia la jerarquía (filtros), el recorrido anterior puede ya no
     existir: se vuelve a la raíz. */
  useEffect(() => {
    setPath([]);
    setSelected(null);
  }, [hierarchy]);

  const levelNodes = useMemo(() => {
    let nodes = tree;
    for (const name of path) {
      const found = nodes.find((n) => n.name === name);
      nodes = found && found.children ? found.children : [];
    }
    return nodes;
  }, [tree, path]);

  const levelTotal = useMemo(
    () => levelNodes.reduce((sum, n) => sum + (n.total || 0), 0),
    [levelNodes]
  );
  const segments = useMemo(
    () => groupSegments(levelNodes, levelTotal),
    [levelNodes, levelTotal]
  );

  const levelLabel = path.length === 0 ? 'Total de gastos' : path[path.length - 1];
  const ariaSummary =
    path.length === 0
      ? `Gastos por departamento, total ${formatMoney(total || 0)}`
      : `Gastos por ${levelLabel}, total ${formatMoney(levelTotal)}`;

  function goUp() {
    if (path.length === 0) return;
    setPath((p) => p.slice(0, -1));
    setSelected(null);
  }

  function handleNode(node) {
    if (!node || node.other) {
      setSelected(node ? node.name : null);
      return;
    }
    if (node.children && node.children.length > 0) {
      setPath((p) => [...p, node.name]);
      setSelected(null);
    } else {
      /* Nivel hoja (marca): se resalta y fija su detalle en la leyenda. */
      setSelected(node.name);
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Escape' && path.length > 0) {
      e.preventDefault();
      goUp();
    }
  }

  const crumbs = [{ name: 'Todos', path: [] }].concat(
    path.map((name, i) => ({ name, path: path.slice(0, i + 1) }))
  );

  if (segments.length === 0) {
    return <p className="panel-nodata-text">Sin gasto registrado en esta selección</p>;
  }

  return (
    <div className="panel-donut" onKeyDown={handleKeyDown}>
      <div className="panel-crumbs-row">
        {path.length > 0 && (
          <button type="button" className="panel-back" onClick={goUp}>
            ← Volver
          </button>
        )}
        <nav className="panel-crumbs" aria-label="Nivel de gastos">
          {path.length > 1 && (
            <span className="panel-crumb-ellipsis" aria-hidden="true">
              …
            </span>
          )}
          {crumbs.map((c, i) => {
            const isLast = i === crumbs.length - 1;
            return (
              <span key={c.path.join('>') || 'root'} className="panel-crumb">
                {isLast ? (
                  <span className="panel-crumb-current" aria-current="true">
                    {c.name}
                  </span>
                ) : (
                  <button
                    type="button"
                    className="panel-crumb-link"
                    onClick={() => {
                      setPath(c.path);
                      setSelected(null);
                    }}
                  >
                    {c.name}
                  </button>
                )}
                {!isLast && (
                  <span className="panel-crumb-sep" aria-hidden="true">
                    {' › '}
                  </span>
                )}
              </span>
            );
          })}
        </nav>
      </div>

      <div className="panel-donut-body">
        <div
          className="panel-donut-chart"
          role="img"
          aria-label={ariaSummary}
        >
          <ResponsiveContainer width="100%" height={280}>
            <PieChart>
              <Tooltip content={<DonutTooltip levelTotal={levelTotal} />} />
              <Pie
                data={segments}
                dataKey="total"
                nameKey="name"
                innerRadius="62%"
                outerRadius="100%"
                paddingAngle={2}
                stroke={surfaceColor}
                strokeWidth={2}
                startAngle={90}
                endAngle={-270}
                isAnimationActive
                animationDuration={300}
                onClick={(_, i) => handleNode(segments[i])}
                onMouseEnter={(_, i) => setActiveIndex(i)}
                onMouseLeave={() => setActiveIndex(null)}
              >
                {segments.map((s, i) => (
                  <Cell
                    key={s.name}
                    fill={s.other ? otherColor : donutColors[i % donutColors.length]}
                    opacity={activeIndex === null || activeIndex === i ? 1 : 0.4}
                  />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="panel-donut-center-wrap">
            {path.length > 0 ? (
              <button
                type="button"
                className="panel-donut-center"
                onClick={goUp}
                aria-label="Subir un nivel"
              >
                <span className="panel-donut-center-label">{levelLabel}</span>
                <span className="panel-donut-center-total money">
                  {formatMoney(levelTotal)}
                </span>
              </button>
            ) : (
              <div className="panel-donut-center" aria-hidden="true">
                <span className="panel-donut-center-label">{levelLabel}</span>
                <span className="panel-donut-center-total money">
                  {formatMoney(levelTotal)}
                </span>
              </div>
            )}
          </div>
        </div>

        <ul className="panel-legend" aria-label={`Detalle de ${levelLabel}`}>
          {segments.map((s, i) => {
            const pct = levelTotal > 0 ? (s.total / levelTotal) * 100 : 0;
            const hasChildren = !s.other && s.children && s.children.length > 0;
            const color = s.other
              ? otherColor
              : donutColors[i % donutColors.length];
            return (
              <li key={s.name}>
                <button
                  type="button"
                  className={`panel-legend-row${
                    selected === s.name ? ' panel-legend-row--selected' : ''
                  }`}
                  onClick={() => handleNode(s)}
                  onMouseEnter={() => setActiveIndex(i)}
                  onMouseLeave={() => setActiveIndex(null)}
                  onFocus={() => setActiveIndex(i)}
                  onBlur={() => setActiveIndex(null)}
                  aria-label={`${s.name}, ${formatMoney(s.total)}, ${pct.toFixed(1)} por ciento${
                    hasChildren ? ', ver detalle' : ''
                  }`}
                >
                  <span
                    className="panel-legend-dot"
                    style={{ backgroundColor: color }}
                    aria-hidden="true"
                  />
                  <span className="panel-legend-name">{s.name}</span>
                  <span className="panel-legend-amount money">
                    {formatMoney(s.total)}
                  </span>
                  <span className="panel-legend-pct">{pct.toFixed(1)}%</span>
                  {hasChildren && (
                    <span className="panel-legend-chevron" aria-hidden="true">
                      ›
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <button
        type="button"
        className="panel-btn-text panel-donut-catalog"
        onClick={() => onOpenCatalog && onOpenCatalog(path)}
      >
        Ver en el catálogo
      </button>
    </div>
  );
}
