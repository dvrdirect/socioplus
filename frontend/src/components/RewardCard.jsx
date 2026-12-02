import ProgressBar from './ProgressBar.jsx';

const money = (n) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n || 0);

/* Tarjeta héroe de recompensa. La usa el panel con datos reales y la
   landing con cifras fijas de ejemplo. Nunca menciona porcentajes. */
export default function RewardCard({ reward = 0, goal = 1200, chip, chipVariant }) {
  let status;
  if (reward >= goal) {
    status =
      'Ya recuperaste tu membresía Ejecutiva. Sigues acumulando hasta el tope de $10,000 al año.';
  } else if (reward >= 600) {
    status = `Ya cubres la diferencia con la Dorada. Te faltan ${money(
      goal - reward
    )} para recuperar los $1,200.`;
  } else {
    status = `Te faltan ${money(
      600 - reward
    )} de recompensa para cubrir la diferencia con la membresía Dorada.`;
  }

  return (
    <div className="card card-hero">
      {chip && (
        <p>
          <span className={`chip ${chipVariant === 'reward' ? 'chip-reward' : ''}`}>{chip}</span>
        </p>
      )}
      <h2>Recompensa acumulada</h2>
      <p className="reward-amount money">{money(reward)}</p>
      <p className="muted">de {money(goal)} para recuperar la membresía Ejecutiva</p>
      <ProgressBar
        value={reward}
        max={goal}
        label={`Recompensa acumulada: ${money(reward)} de ${money(goal)}`}
        markers={[
          { value: 600, label: 'Cubres la diferencia con la Dorada' },
          { value: 1200, label: 'Membresía recuperada' }
        ]}
      />
      <p>{status}</p>
      <p className="muted" style={{ marginBottom: 0 }}>
        Tope anual: $10,000.
      </p>
    </div>
  );
}
