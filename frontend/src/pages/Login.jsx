import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api.js';
import { enterDemo } from '../demo.js';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  async function handleEmailLogin(e) {
    e.preventDefault();
    setError('');
    try {
      const { data } = await api.post('/auth/login', { email, password });
      // TODO: si data.mfaRequired, pedir el código TOTP antes de guardar el token
      localStorage.setItem('token', data.token);
      navigate('/');
    } catch {
      setError('Correo o contraseña incorrectos.');
    }
  }

  function handleDemo() {
    enterDemo();
    navigate('/');
  }

  return (
    <div className="card">
      <h1>Iniciar sesión</h1>
      <p className="muted">Entra con tu cuenta para llevar el control de tu membresía.</p>
      <p>
        <button onClick={() => (window.location.href = `${API_URL}/auth/google`)}>
          Continuar con Google
        </button>{' '}
        <button
          className="secondary"
          onClick={() => (window.location.href = `${API_URL}/auth/facebook`)}
        >
          Continuar con Facebook
        </button>
      </p>
      <p>
        <button className="secondary" onClick={handleDemo}>
          Entrar en modo demo
        </button>
      </p>
      <p className="muted">
        Para ver el panel con datos de ejemplo, sin cuenta todavía.
      </p>
      <hr />
      <form onSubmit={handleEmailLogin}>
        <label>
          Correo
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        <label>
          Contraseña
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        {error && <p style={{ color: 'red' }}>{error}</p>}
        <button type="submit">Entrar con correo</button>
      </form>
    </div>
  );
}
