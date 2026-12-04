import { useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Catalogo from './pages/Catalogo.jsx';
import Tickets from './pages/Tickets.jsx';
import Simulador from './pages/Simulador.jsx';
import Landing from './pages/Landing.jsx';
import Terminos from './pages/Terminos.jsx';
import Privacidad from './pages/Privacidad.jsx';
import AuthCallback from './pages/AuthCallback.jsx';
import Logo from './components/Logo.jsx';
import WhatsAppFloat from './components/WhatsAppFloat.jsx';
import { getStoredTheme, setTheme, THEME_OPTIONS } from './theme.js';
import { isDemo, exitDemo } from './demo.js';
import { APP_NAME } from './config.js';

// El modo demo solo existe en builds de pruebas (VITE_DEMO_MODE=true).
const DEMO_ENABLED = import.meta.env.VITE_DEMO_MODE === 'true';

function ProtectedRoute({ children }) {
  const token = localStorage.getItem('token');
  const location = useLocation();
  if (!token) return <Navigate to="/login" state={{ from: location }} replace />;
  return children;
}

const ICON_PANEL = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <rect x="3" y="3" width="8" height="8" rx="1" />
    <rect x="13" y="3" width="8" height="8" rx="1" />
    <rect x="3" y="13" width="8" height="8" rx="1" />
    <rect x="13" y="13" width="8" height="8" rx="1" />
  </svg>
);

const ICON_TICKET = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M5 3h14v18l-2.3-1.5L14.5 21l-2.5-1.5L9.5 21l-2.2-1.5L5 21V3z" />
    <line x1="9" y1="8" x2="15" y2="8" />
    <line x1="9" y1="12" x2="15" y2="12" />
  </svg>
);

const ICON_CHART = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <line x1="4" y1="20" x2="20" y2="20" />
    <line x1="8" y1="16" x2="8" y2="10" />
    <line x1="12" y1="16" x2="12" y2="6" />
    <line x1="16" y1="16" x2="16" y2="12" />
  </svg>
);

/* Selector de tema en el menú Cuenta (ver theme.js): radios accesibles
   con fieldset/legend; cambia el tema sin recargar y persiste en
   localStorage. El menú permanece abierto al elegir, para comparar;
   se cierra al navegar o con Salir. Se sincroniza con el evento
   'socioplus-theme' por si el tema cambia desde otro sitio. */
function ThemeSelector() {
  const [theme, setThemeState] = useState(getStoredTheme());

  useEffect(() => {
    const sync = () => setThemeState(getStoredTheme());
    window.addEventListener('socioplus-theme', sync);
    return () => window.removeEventListener('socioplus-theme', sync);
  }, []);

  return (
    <fieldset className="theme-selector">
      <legend>Tema</legend>
      {THEME_OPTIONS.map((option) => (
        <label key={option.value} className="theme-option">
          <input
            type="radio"
            name="socioplus-theme"
            value={option.value}
            checked={theme === option.value}
            onChange={() => setTheme(option.value)}
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}

function AppShell({ children }) {
  const token = localStorage.getItem('token');
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  function handleLogout() {
    setMenuOpen(false);
    if (DEMO_ENABLED && isDemo()) exitDemo();
    else localStorage.removeItem('token');
    navigate('/login');
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <header className="app-header">
        <div className="app-header-inner">
          <Link
            to={token ? '/panel' : '/'}
            className="logo"
            aria-label={`${APP_NAME}, ir al inicio`}
          >
            <Logo expandable />
          </Link>
          <nav className="app-nav" aria-label="Principal">
            <NavLink to="/panel">Panel</NavLink>
            <NavLink to="/tickets">Tickets</NavLink>
            <NavLink to="/simulador">Simulador</NavLink>
          </nav>
          {token ? (
            <div className="account-menu">
              <button
                type="button"
                className="btn-secondary"
                aria-expanded={menuOpen}
                aria-haspopup="true"
                onClick={() => setMenuOpen((v) => !v)}
              >
                Cuenta
              </button>
              {menuOpen && (
                <div className="account-menu-list">
                  <Link to="/terminos" onClick={() => setMenuOpen(false)}>
                    Términos y Condiciones
                  </Link>
                  <Link to="/privacidad" onClick={() => setMenuOpen(false)}>
                    Aviso de privacidad
                  </Link>
                  <ThemeSelector />
                  <button type="button" onClick={handleLogout}>
                    Salir
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link className="btn btn-secondary" to="/login">
              Iniciar sesión
            </Link>
          )}
        </div>
        {DEMO_ENABLED && isDemo() && (
          <p className="demo-banner">
            <span className="demo-banner-inner">
              Modo de pruebas: estás viendo datos de ejemplo.
            </span>
          </p>
        )}
      </header>

      <main className="app-main" id="contenido">
        {children}
      </main>

      <footer className="app-footer">
        <Link to="/terminos">Términos y Condiciones</Link> ·{' '}
        <Link to="/privacidad">Aviso de privacidad</Link>
      </footer>

      {token && (
        <nav className="bottom-nav" aria-label="Principal">
          <NavLink to="/panel">
            {ICON_PANEL}
            Panel
          </NavLink>
          <NavLink to="/tickets">
            {ICON_TICKET}
            Tickets
          </NavLink>
          <NavLink to="/simulador">
            {ICON_CHART}
            Simulador
          </NavLink>
        </nav>
      )}
    </div>
  );
}

export default function App() {
  useEffect(() => {
    document.title = `${APP_NAME}: sigue tu recompensa y recupera tu membresía`;
  }, []);

  return (
    <>
      <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/terminos" element={<Terminos />} />
      <Route path="/privacidad" element={<Privacidad />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route
        path="/panel"
        element={
          <ProtectedRoute>
            <AppShell>
              <Dashboard />
            </AppShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/panel/catalogo"
        element={
          <ProtectedRoute>
            <AppShell>
              <Catalogo />
            </AppShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/tickets"
        element={
          <ProtectedRoute>
            <AppShell>
              <Tickets />
            </AppShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/simulador"
        element={
          <AppShell>
            <Simulador />
          </AppShell>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <WhatsAppFloat />
    </>
  );
}
