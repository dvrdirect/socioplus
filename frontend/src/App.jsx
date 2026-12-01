import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Tickets from './pages/Tickets.jsx';
import Simulador from './pages/Simulador.jsx';

function ProtectedRoute({ children }) {
  const token = localStorage.getItem('token');
  const location = useLocation();
  if (!token) return <Navigate to="/login" state={{ from: location }} replace />;
  return children;
}

export default function App() {
  const token = localStorage.getItem('token');
  return (
    <div className="app">
      <header>
        <Link to="/" className="logo">
          SocioPlus
        </Link>
        {token && (
          <nav>
            <Link to="/">Panel</Link>
            <Link to="/tickets">Tickets</Link>
            <Link to="/simulador">Simulador 2%</Link>
          </nav>
        )}
      </header>
      <main>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/tickets"
            element={
              <ProtectedRoute>
                <Tickets />
              </ProtectedRoute>
            }
          />
          <Route
            path="/simulador"
            element={
              <ProtectedRoute>
                <Simulador />
              </ProtectedRoute>
            }
          />
        </Routes>
      </main>
    </div>
  );
}
