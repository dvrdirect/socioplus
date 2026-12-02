import { useState } from 'react';
import ProgressBar from '../components/ProgressBar.jsx';
import MilestoneIcon from '../components/MilestoneIcon.jsx';

const money = (n) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n || 0);
const money0 = (n) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0
  }).format(n || 0);

// Punto de equilibrio de la recompensa (informe):
// $30,000 netos para cubrir la diferencia de $600 frente a la Dorada.
// $60,000 netos para cubrir los $1,200 totales. Tope anual: $10,000.
export default function Simulador() {
  const [monthly, setMonthly] = useState(5000);
  const [error, setError] = useState('');

  const annualNet = monthly * 12;
  const reward = Math.min(annualNet * 0.02, 10000);

  // Los hitos llevan el estado: el veredicto solo aporta el equivalente
  // mensual, que no está en la lista.
  const milestones = [
    {
      threshold: 30000,
      title: 'Cubres la diferencia de $600',
      achieved: annualNet >= 30000,
      status:
        annualNet >= 30000
          ? 'Cubierta'
          : `Faltan ${money0(30000 - annualNet)} al año`
    },
    {
      threshold: 60000,
      title: 'Recuperas los $1,200',
      achieved: annualNet >= 60000,
      status:
        annualNet >= 60000
          ? 'Recuperada'
          : `Faltan ${money0(60000 - annualNet)} al año`
    }
  ];

  let verdict;
  if (!monthly) {
    verdict = 'Escribe cuánto gastas al mes para ver tu recompensa.';
  } else if (annualNet < 30000) {
    verdict = `Te faltan unos ${money0((30000 - annualNet) / 12)} al mes para cubrir la diferencia.`;
  } else if (annualNet < 60000) {
    verdict = `Te faltan unos ${money0((60000 - annualNet) / 12)} al mes para recuperar los $1,200 completos.`;
  } else {
    verdict = 'Recuperas los $1,200 completos de tu membresía Ejecutiva.';
  }

  function handleChange(e) {
    const value = Number(e.target.value);
    if (Number.isNaN(value) || value < 0) {
      setError('Escribe una cantidad mayor o igual a $0.');
      return;
    }
    setError('');
    setMonthly(value);
  }

  return (
    <div>
      <h1>Simulador de recompensa</h1>
      <div className="sim-layout">
        <div className="card">
          <div className="field">
            <label htmlFor="sim-monthly">
              ¿Cuánto gastas al mes en tu tienda de mayoreo (sin impuestos)?
            </label>
            <div className="input-affix">
              <span className="affix" aria-hidden="true">
                $
              </span>
              <input
                id="sim-monthly"
                type="number"
                inputMode="decimal"
                min="0"
                value={monthly}
                onChange={handleChange}
                aria-invalid={error ? 'true' : undefined}
                aria-describedby={error ? 'sim-monthly-error' : undefined}
              />
              <span className="affix" aria-hidden="true">
                MXN al mes
              </span>
            </div>
            {error && (
              <p className="field-error" id="sim-monthly-error">
                {error}
              </p>
            )}
          </div>
          <p className="muted">
            Equivalencias: $30,000 al año son $2,500 al mes; $60,000 al año son $5,000 al mes.
          </p>
        </div>

        <div className="card">
          <p className="metric-label">Gasto anual neto</p>
          <p className="sim-figure money">{money(annualNet)}</p>
          <p className="metric-label">Recompensa al año</p>
          <p className="sim-figure money" style={{ color: 'var(--color-reward)' }}>
            {money(reward)}
          </p>
          <ProgressBar
            value={annualNet}
            max={60000}
            label={`Gasto anual neto: ${money(annualNet)} de ${money(60000)}`}
            valuetext={`${money0(annualNet)} de ${money0(60000)} al año`}
            nodes={milestones.map((m) => ({ value: m.threshold, achieved: m.achieved }))}
          />
          <ul className="milestones">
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
          <p aria-live="polite">{verdict}</p>
          {reward >= 10000 && <p>Llegaste al tope de $10,000 al año.</p>}
        </div>
      </div>
    </div>
  );
}
