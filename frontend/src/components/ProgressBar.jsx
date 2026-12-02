/* Barra de progreso con marcadores de meta.
   Props: value, max, markers [{ value, label }], label (aria). */
export default function ProgressBar({ value, max, markers = [], label }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div>
      <div
        className="progress"
        role="progressbar"
        aria-label={label}
        aria-valuenow={Math.round(value)}
        aria-valuemin={0}
        aria-valuemax={max}
      >
        <div className="progress-fill" style={{ width: `${pct}%` }} />
        {markers.map((m) => {
          const mpct = Math.max(0, Math.min(100, (m.value / max) * 100));
          return (
            <span
              key={m.value}
              className="progress-marker"
              style={{ left: `${mpct}%` }}
              title={m.label}
            >
              <span
                className="progress-marker-label"
                style={{
                  left: '0',
                  transform: mpct >= 95 ? 'translateX(-100%)' : 'translateX(-50%)'
                }}
              >
                {m.label}
              </span>
            </span>
          );
        })}
      </div>
      <div className="progress-scale" aria-hidden="true">
        <span>$0</span>
        <span>${max.toLocaleString('es-MX')}</span>
      </div>
    </div>
  );
}
