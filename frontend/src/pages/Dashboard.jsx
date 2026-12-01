import { useEffect, useState } from 'react';
import api from '../services/api.js';

const money = (n) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n || 0);

export default function Dashboard() {
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    api
      .get('/tickets/summary')
      .then(({ data }) => setSummary(data))
      .catch(() => setSummary({ totalSpent: 0, eligibleTotal: 0, reward2pct: 0, ticketCount: 0 }));
  }, []);

  if (!summary) return <p>Cargando…</p>;

  // Meta: recuperar la membresía Ejecutiva ($1,200). Tope anual del 2%: $10,000.
  const goal = 1200;
  const progress = Math.min(100, (summary.reward2pct / goal) * 100);

  return (
    <div>
      <h1>Tu membresía</h1>
      <div className="card">
        <h2>Recompensa del 2% acumulada</h2>
        <p style={{ fontSize: '2rem', margin: 0 }}>{money(summary.reward2pct)}</p>
        <p className="muted">
          de {money(goal)} para recuperar la membresía Ejecutiva
        </p>
        <div className="progress">
          <div style={{ width: `${progress}%` }} />
        </div>
      </div>
      <div className="card">
        <p>
          <strong>Gasto elegible acumulado:</strong> {money(summary.eligibleTotal)}
        </p>
        <p>
          <strong>Gasto total registrado:</strong> {money(summary.totalSpent)}
        </p>
        <p>
          <strong>Tickets registrados:</strong> {summary.ticketCount}
        </p>
        <p className="muted">
          Solo cuentan compras elegibles antes de impuestos. No cuentan gasolina,
          seguros ni el pago de la membresía.
        </p>
      </div>
    </div>
  );
}
