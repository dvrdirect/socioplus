const money = (n) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n || 0);
const money0 = (n) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0
  }).format(n || 0);

/* Iconos de hito: palomita cuando está cumplido, bandera cuando falta.
   El estado no depende solo del color: también cambia el icono y el texto. */
function MilestoneIcon({ achieved }) {
  if (achieved) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M20 6 9 17l-5-5" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
      <line x1="4" y1="22" x2="4" y2="15" />
    </svg>
  );
}

/* Tarjeta héroe de recompensa (rediseño dic 2026). La barra es solo gráfica:
   el progreso y dos nodos con icono; todo el texto vive en la lista de
   hitos debajo. La usa el panel con datos reales y la landing con cifras
   fijas de ejemplo. Nunca menciona porcentajes. */
export default function RewardCard({ reward = 0, goal = 1200, chip }) {
  const dorada = 600; // umbral de la Dorada (la mitad de la meta)
  const pct = Math.max(0, Math.min(100, (reward / goal) * 100));
  const milestones = [
    {
      threshold: dorada,
      title: 'Membresía Dorada',
      achieved: reward >= dorada,
      status: reward >= dorada ? 'Desbloqueada' : `Faltan ${money0(dorada - reward)}`
    },
    {
      threshold: goal,
      title: 'Membresía Ejecutiva',
      achieved: reward >= goal,
      status: reward >= goal ? 'Recuperada' : `Faltan ${money0(goal - reward)}`
    }
  ];

  return (
    <div className="card reward-card">
      {chip && (
        <p className="hero-chip-row">
          <span className="hero-chip">{chip}</span>
        </p>
      )}
      <h2 className="hero-title">Tu recompensa</h2>
      <p className="hero-amount money">{money(reward)}</p>
      <p className="hero-subtitle">de {money0(goal)} para la membresía Ejecutiva</p>
      <div className="hero-progress-wrap">
        <div
          className="hero-progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={goal}
          aria-valuenow={Math.round(reward)}
          aria-valuetext={`${money0(reward)} de ${money0(goal)} acumulados`}
          aria-label={`Recompensa acumulada: ${money(reward)} de ${money0(goal)}`}
        >
          <div className="hero-progress-fill" style={{ width: `${pct}%` }} />
          {milestones.map((m) => (
            <span
              key={m.threshold}
              className={`hero-node ${m.achieved ? 'hero-node--done' : 'hero-node--todo'}`}
              style={{
                left: `${Math.max(0, Math.min(100, (m.threshold / goal) * 100))}%`
              }}
              aria-hidden="true"
            >
              <MilestoneIcon achieved={m.achieved} />
            </span>
          ))}
        </div>
      </div>
      <ul className="hero-milestones">
        {milestones.map((m) => (
          <li key={m.threshold} className="hero-milestone">
            <span
              className={`hero-milestone-icon ${
                m.achieved ? 'hero-milestone-icon--done' : 'hero-milestone-icon--todo'
              }`}
              aria-hidden="true"
            >
              <MilestoneIcon achieved={m.achieved} />
            </span>
            <div>
              <p className="hero-milestone-title">{m.title}</p>
              <p className="hero-milestone-status">{m.status}</p>
            </div>
            <span
              className={`hero-milestone-amount money ${
                m.achieved ? 'hero-milestone-amount--done' : ''
              }`}
            >
              {money0(m.threshold)}
            </span>
          </li>
        ))}
      </ul>
      <p className="hero-footer">Máximo al año: $10,000</p>
    </div>
  );
}
