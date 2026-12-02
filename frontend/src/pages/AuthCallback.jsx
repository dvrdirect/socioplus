import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Notice from '../components/Notice.jsx';

/* El backend redirige aquí tras el inicio de sesión social con ?token=.
   Guarda el token y lleva al panel; sin token muestra el error. */
export default function AuthCallback() {
  const [error, setError] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('token');
    if (token) {
      localStorage.setItem('token', token);
      navigate('/panel', { replace: true });
    } else {
      setError(true);
    }
  }, [navigate]);

  if (error) {
    return (
      <main className="auth-page">
        <div className="auth-card card">
          <Notice variant="error">No pudimos entrar con esa cuenta. Inténtalo de nuevo.</Notice>
          <p>
            <Link to="/login">Volver al inicio de sesión</Link>
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="auth-page">
      <p>Entrando…</p>
    </main>
  );
}
