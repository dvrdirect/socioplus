import { useState } from 'react';

const money = (n) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n || 0);

// Punto de equilibrio del 2% Ejecutivo (informe):
// $30,000 netos para cubrir la diferencia de $600 frente a la Dorada.
// $60,000 netos para cubrir los $1,200 totales. Tope anual: $10,000.
export default function Simulador() {
  const [monthly, setMonthly] = useState(5000);

  const annualNet = monthly * 12;
  const reward = Math.min(annualNet * 0.02, 10000);
  const toDiff = Math.max(0, 30000 - annualNet);
  const toFull = Math.max(0, 60000 - annualNet);

  return (
    <div>
      <h1>Simulador del 2% Ejecutivo</h1>
      <div className="card">
        <label>
          ¿Cuánto gastas al mes en Costco (sin impuestos)?
          <input
            type="number"
            min="0"
            value={monthly}
            onChange={(e) => setMonthly(Number(e.target.value))}
          />
        </label>
        <p>
          <strong>Gasto anual neto:</strong> {money(annualNet)}
        </p>
        <p>
          <strong>Recompensa del 2% al año:</strong> {money(reward)}
        </p>
        <div className="progress">
          <div style={{ width: `${Math.min(100, (annualNet / 60000) * 100)}%` }} />
        </div>
        <p>
          {toFull === 0
            ? 'Con ese gasto recuperas los $1,200 completos de la membresía Ejecutiva.'
            : `Te faltan ${money(toFull)} para recuperar los $1,200 completos.`}
        </p>
        <p className="muted">
          {toDiff === 0
            ? 'Ya cubres la diferencia de $600 frente a la membresía Dorada.'
            : `Te faltan ${money(toDiff)} para cubrir la diferencia de $600 frente a la Dorada.`}
        </p>
      </div>
    </div>
  );
}
