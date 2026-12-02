import MilestoneIcon from './MilestoneIcon.jsx';

/* Barra de progreso solo gráfica, con nodos de hito (rediseño dic 2026).
   Sin texto ni escala: la información vive en la lista de hitos que la
   acompaña. Props: value, max, nodes [{ value, achieved }], label (nombre
   accesible), valuetext (valor leído por el lector de pantalla),
   tone: 'light' (tarjetas claras, relleno azul) o 'hero' (tarjeta oscura
   de recompensa, relleno rosa). Los nodos son decorativos. */
export default function ProgressBar({ value, max, nodes = [], label, valuetext, tone = 'light' }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="progress-wrap">
      <div
        className={`progress${tone === 'hero' ? ' progress--hero' : ''}`}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.round(value)}
        aria-valuetext={valuetext}
        aria-label={label}
      >
        <div className="progress-fill" style={{ width: `${pct}%` }} />
        {nodes.map((n) => {
          const npct = Math.max(0, Math.min(100, (n.value / max) * 100));
          return (
            <span
              key={n.value}
              className={`progress-node ${n.achieved ? 'progress-node--done' : 'progress-node--todo'}`}
              style={{ left: `${npct}%` }}
              aria-hidden="true"
            >
              <MilestoneIcon achieved={n.achieved} />
            </span>
          );
        })}
      </div>
    </div>
  );
}
