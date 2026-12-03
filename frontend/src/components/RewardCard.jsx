import ProgressBar from './ProgressBar.jsx';
import MilestoneIcon from './MilestoneIcon.jsx';

const money = (n) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n || 0);
const money0 = (n) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0
  }).format(n || 0);

/* Tarjeta héroe de recompensa (rediseño dic 2026). La barra es solo gráfica:
   el progreso y dos nodos con icono; todo el texto vive en la lista de
   hitos debajo. La usa el panel con datos reales y la landing con cifras
   fijas de ejemplo. Nunca menciona porcentajes.
   Variante "panel" (solo la usa el panel): sin subtítulo, sin mini barra
   y sin lista de hitos; conserva título, cifra de cashback y mensaje. La
   paleta de esta variante vive en panel.css (.reward-card--panel). El
   render por omisión (landing) no cambia. */
export default function RewardCard({ reward = 0, goal = 1200, chip, variant }) {
  const isPanel = variant === 'panel';
  const dorada = 600; // umbral de la Dorada (la mitad de la meta)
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
    <div className={`card reward-card${isPanel ? ' reward-card--panel' : ''}`}>
      {chip && (
        <p className="hero-chip-row">
          <span className="hero-chip">{chip}</span>
        </p>
      )}
      <h2 className="hero-title">Tu recompensa</h2>
      <p className="hero-amount money">{money(reward)}</p>
      {!isPanel && (
        <>
          <p className="hero-subtitle">de {money0(goal)} para la membresía Ejecutiva</p>
          <ProgressBar
            tone="hero"
            value={reward}
            max={goal}
            label={`Recompensa acumulada: ${money(reward)} de ${money0(goal)}`}
            valuetext={`${money0(reward)} de ${money0(goal)} acumulados`}
            nodes={milestones.map((m) => ({ value: m.threshold, achieved: m.achieved }))}
          />
          <ul className="milestones milestones--hero">
            {milestones.map((m) => (
              <li key={m.threshold} className="milestone">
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
                  {money0(m.threshold)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="hero-footer">Máximo al año: $10,000</p>
    </div>
  );
}
