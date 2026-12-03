import MilestoneIcon from './MilestoneIcon.jsx';

const money0 = (n) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0
  }).format(n || 0);

/* Barra de progreso solo gráfica, con nodos de hito (rediseño dic 2026).
   Sin texto ni escala en los tonos light/hero: la información vive en la
   lista de hitos que la acompaña. Props: value, max, nodes
   [{ value, achieved, label? }], label (nombre accesible), valuetext
   (valor leído por el lector de pantalla), tone: 'light' (tarjetas claras,
   relleno azul), 'hero' (tarjeta oscura de recompensa, relleno rosa) o
   'dark' (sección oscura del panel, relleno claro sobre pista oscura).
   El tono 'dark' agrega globo con el porcentaje actual, relleno mínimo de
   6 px cuando el valor es mayor que 0 y etiquetas de monto bajo los nodos
   (bubbleText / showBubble opcionales; por omisión el globo se muestra
   solo en 'dark' con el porcentaje calculado). Los tonos 'light' y 'hero'
   no cambian. */
export default function ProgressBar({
  value,
  max,
  nodes = [],
  label,
  valuetext,
  tone = 'light',
  bubbleText,
  showBubble
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const isDark = tone === 'dark';
  const withBubble = showBubble !== undefined ? showBubble : isDark;
  return (
    <div className="progress-wrap">
      <div
        className={`progress${tone === 'hero' ? ' progress--hero' : ''}${
          isDark ? ' progress--dark' : ''
        }`}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={isDark ? value : Math.round(value)}
        aria-valuetext={valuetext}
        aria-label={label}
      >
        <div
          className="progress-fill"
          style={{
            width: isDark && value > 0 ? `max(${pct}%, 6px)` : `${pct}%`
          }}
        />
        {withBubble && (
          <span
            className="progress-bubble"
            style={{ left: `${Math.min(92, Math.max(8, pct))}%` }}
            aria-hidden="true"
          >
            {bubbleText !== undefined ? bubbleText : `${pct.toFixed(2)}%`}
          </span>
        )}
        {nodes.map((n) => {
          const npct = Math.max(0, Math.min(100, (n.value / max) * 100));
          return (
            <span
              key={n.value}
              className={`progress-node ${n.achieved ? 'progress-node--done' : 'progress-node--todo'}`}
              style={{ left: `${npct}%` }}
              aria-hidden="true"
            >
              {/* En tono oscuro el nodo pendiente es hueco, sin icono. */}
              {isDark ? n.achieved && <MilestoneIcon achieved /> : <MilestoneIcon achieved={n.achieved} />}
            </span>
          );
        })}
      </div>
      {isDark && nodes.length > 0 && (
        <div className="progress-node-labels" aria-hidden="true">
          {nodes.map((n) => {
            const npct = Math.max(0, Math.min(100, (n.value / max) * 100));
            const align = npct <= 0 ? 'start' : npct >= 100 ? 'end' : 'center';
            return (
              <span
                key={n.value}
                className={`progress-node-label progress-node-label--${align}`}
                style={{ left: `${npct}%` }}
              >
                {n.label !== undefined ? n.label : money0(n.value)}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
