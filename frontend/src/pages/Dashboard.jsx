import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import api from '../services/api.js';
import RewardCard from '../components/RewardCard.jsx';
import Notice from '../components/Notice.jsx';

const money = (n) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n || 0);

const DEMO_ENABLED = import.meta.env.VITE_DEMO_MODE === 'true';

export default function Dashboard() {
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (location.state && location.state.ticketAdded) {
      setShowToast(true);
      const t = setTimeout(() => setShowToast(false), 4000);
      navigate(location.pathname, { replace: true, state: {} });
      return () => clearTimeout(t);
    }
  }, [location, navigate]);

  function load() {
    setError(false);
    api
      .get('/tickets/summary')
      .then(({ data }) => setSummary(data))
      .catch(() => setError(true));
  }

  useEffect(load, []);

  const isDemo =
    DEMO_ENABLED &&
    typeof window !== 'undefined' &&
    window.localStorage.getItem('demo') === '1';

  if (error && !summary) {
    return (
      <div>
        <h1>Tu membresía</h1>
        <Notice variant="error">No pudimos cargar tu información.</Notice>
        <button type="button" onClick={load}>
          Reintentar
        </button>
      </div>
    );
  }

  if (!summary) {
    return (
      <div>
        <h1>Tu membresía</h1>
        <div className="card" aria-busy="true">
          <div className="skeleton" style={{ height: 56, width: '60%', marginBottom: 12 }} />
          <div className="skeleton" style={{ height: 12, marginBottom: 12 }} />
          <div className="skeleton" style={{ height: 12, width: '80%' }} />
        </div>
        <div className="metric-grid">
          {[0, 1, 2].map((i) => (
            <div className="card" key={i} aria-busy="true">
              <div className="skeleton" style={{ height: 28, width: '50%', marginBottom: 8 }} />
              <div className="skeleton" style={{ height: 14, width: '80%' }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const empty = summary.ticketCount === 0;

  return (
    <div>
      <h1>Tu membresía</h1>
      {showToast && (
        <div className="toast" role="status">
          Ticket agregado.
        </div>
      )}
      <RewardCard
        reward={summary.reward2pct}
        chip={isDemo ? 'Ejemplo ilustrativo' : undefined}
      />
      {empty && (
        <div className="card">
          <p>Aún no registras tickets.</p>
          <Link className="btn btn-block" to="/tickets">
            Subir mi primer ticket
          </Link>
        </div>
      )}
      <div className="metric-grid">
        <div className="card">
          <p className="metric-value money">{money(summary.eligibleTotal)}</p>
          <p className="metric-label">Gasto elegible acumulado</p>
        </div>
        <div className="card">
          <p className="metric-value money">{money(summary.totalSpent)}</p>
          <p className="metric-label">Gasto total registrado</p>
        </div>
        <div className="card">
          <p className="metric-value money">{summary.ticketCount}</p>
          <p className="metric-label">Tickets registrados</p>
        </div>
      </div>
      <details className="details-box">
        <summary>Qué no cuenta</summary>
        <ul>
          <li>Gasolina</li>
          <li>Seguros</li>
          <li>El pago de la membresía</li>
        </ul>
      </details>
    </div>
  );
}
