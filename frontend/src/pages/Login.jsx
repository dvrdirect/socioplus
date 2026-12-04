import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api.js';
import Notice from '../components/Notice.jsx';
import Logo from '../components/Logo.jsx';
import { APP_NAME } from '../config.js';

// El modo demo solo existe en builds de pruebas (VITE_DEMO_MODE=true).
// En producción, este bloque se elimina al compilar.
const DEMO_ENABLED = import.meta.env.VITE_DEMO_MODE === 'true';

const API_URL = import.meta.env.VITE_API_URL || '/api';

// Inicio social desactivado por ahora (decisión de Daniel, 4 dic 2026):
// Google/Facebook necesitan HTTPS en el callback y aún no hay dominio.
// Cambiar a true cuando el auth social esté habilitado en el backend.
const SOCIAL_ENABLED = false;

const GOOGLE_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z"
    />
  </svg>
);

const FACEBOOK_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#0866FF"
      d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z"
    />
  </svg>
);

export default function Login() {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [notice, setNotice] = useState(null); // { variant, text }
  const [emailError, setEmailError] = useState('');
  const [loading, setLoading] = useState(false);
  const [socialError, setSocialError] = useState('');
  const [mfaStep, setMfaStep] = useState(false);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaError, setMfaError] = useState('');
  const navigate = useNavigate();

  function validEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  async function handleEmailSubmit(e) {
    e.preventDefault();
    setNotice(null);
    setEmailError('');
    setSocialError('');
    if (!validEmail(email)) {
      setEmailError('Escribe un correo válido.');
      return;
    }
    if (mode === 'register' && !accepted) {
      setNotice({
        variant: 'error',
        text: 'Para crear tu cuenta, acepta los Términos y Condiciones.'
      });
      return;
    }
    setLoading(true);
    try {
      const endpoint = mode === 'register' ? '/auth/register' : '/auth/login';
      const payload =
        mode === 'register'
          ? { email, password, displayName: name.trim() || undefined }
          : { email, password };
      const { data } = await api.post(endpoint, payload);
      if (data.mfaRequired) {
        setMfaStep(true);
        return;
      }
      localStorage.setItem('token', data.token);
      navigate('/panel');
    } catch (err) {
      if (!err.response) {
        setNotice({
          variant: 'error',
          text: 'No pudimos conectar. Revisa tu internet e inténtalo de nuevo.'
        });
      } else if (err.response.status === 400 && mode === 'register') {
        setNotice({ variant: 'error', text: 'Ese correo ya tiene cuenta.' });
      } else {
        setNotice({
          variant: 'error',
          text: 'Correo o contraseña incorrectos. Revisa tus datos e inténtalo de nuevo.'
        });
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleMfaSubmit(e) {
    e.preventDefault();
    setMfaError('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', {
        email,
        password,
        mfaToken: mfaCode
      });
      localStorage.setItem('token', data.token);
      navigate('/panel');
    } catch (err) {
      if (!err.response) {
        setMfaError('No pudimos conectar. Revisa tu internet e inténtalo de nuevo.');
      } else {
        setMfaError('El código no es correcto o ya venció. Inténtalo con el código más reciente.');
      }
    } finally {
      setLoading(false);
    }
  }

  function handleDemo() {
    if (!DEMO_ENABLED) return;
    import('../demo.js').then(({ enterDemo }) => {
      enterDemo();
      navigate('/panel');
    });
  }

  if (mfaStep) {
    return (
      <main className="auth-page">
        <div className="auth-card card">
          <h1>Verifica tu identidad</h1>
          <p className="muted">Escribe el código de 6 dígitos de tu app de autenticación.</p>
          <form onSubmit={handleMfaSubmit}>
            <div className="field">
              <label htmlFor="mfa-code">Código de verificación</label>
              <input
                id="mfa-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
                required
                style={{ fontVariantNumeric: 'tabular-nums' }}
              />
              {mfaError && <p className="field-error">{mfaError}</p>}
            </div>
            <button type="submit" className="btn-block" disabled={loading}>
              {loading ? 'Verificando…' : 'Verificar'}
            </button>
          </form>
          <p>
            <button
              type="button"
              className="btn-text"
              onClick={() => {
                setMfaStep(false);
                setMfaCode('');
                setMfaError('');
              }}
            >
              Volver
            </button>
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="auth-page auth-login">
      <div className="auth-login-inner">
        <p className="auth-back">
          <Link to="/">← Volver al inicio</Link>
        </p>
        <Link to="/" className="logo auth-logo" aria-label={`${APP_NAME}, ir al inicio`}>
          <Logo variant="vertical" />
        </Link>
        <h1 className="auth-title">{mode === 'register' ? 'Crea tu cuenta' : 'Inicia sesión'}</h1>
        <p className="auth-subtitle">Entra para llevar el control de tu membresía.</p>

        <div className="auth-card card">
          {notice && <Notice variant={notice.variant}>{notice.text}</Notice>}
        {socialError && <Notice variant="error">{socialError}</Notice>}

        {/* Inicio social desactivado por ahora (decisión de Daniel, 4 dic 2026):
            Google/Facebook necesitan HTTPS en el callback y aún no hay dominio.
            Poner SOCIAL_ENABLED en true para reactivarlo. */}
        {SOCIAL_ENABLED && (
          <div className="auth-social">
            <button
              type="button"
              className="btn-social"
              disabled={loading}
              onClick={() => (window.location.href = `${API_URL}/auth/google`)}
            >
              {GOOGLE_ICON} Continuar con Google
            </button>
            <button
              type="button"
              className="btn-social"
              disabled={loading}
              onClick={() => (window.location.href = `${API_URL}/auth/facebook`)}
            >
              {FACEBOOK_ICON} Continuar con Facebook
            </button>
          </div>
        )}

        {SOCIAL_ENABLED && (
          <div className="auth-divider" role="separator">
            o con tu correo
          </div>
        )}

        <form onSubmit={handleEmailSubmit} noValidate>
          {mode === 'register' && (
            <div className="field">
              <label htmlFor="login-name">Nombre</label>
              <input
                id="login-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          )}
          <div className="field">
            <label htmlFor="login-email">Correo</label>
            <input
              id="login-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="tu@correo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={emailError ? 'true' : undefined}
              aria-describedby={emailError ? 'login-email-error' : undefined}
              required
            />
            {emailError && (
              <p className="field-error" id="login-email-error">
                {emailError}
              </p>
            )}
          </div>
          <div className="field field--password">
            <label htmlFor="login-password">Contraseña</label>
            <div className="password-wrap">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                className="btn-text password-toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                aria-pressed={showPassword}
              >
                {showPassword ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
          </div>

          {mode === 'login' && (
            <p className="auth-forgot">
              <Link to="#">¿Olvidaste tu contraseña?</Link>
            </p>
          )}

          {mode === 'register' && (
            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(e) => setAccepted(e.target.checked)}
                aria-describedby="terms-error"
              />
              <span>
                Acepto los{' '}
                <Link to="/terminos" target="_blank" rel="noopener">
                  Términos y Condiciones
                </Link>{' '}
                y el{' '}
                <Link to="/privacidad" target="_blank" rel="noopener">
                  Aviso de privacidad
                </Link>
                .
              </span>
            </label>
          )}

          <button type="submit" className="btn-block" disabled={loading}>
            {loading
              ? mode === 'register'
                ? 'Creando cuenta…'
                : 'Entrando…'
              : mode === 'register'
                ? 'Crear cuenta'
                : 'Entrar con correo'}
          </button>
        </form>

        <p className="auth-switch">
          {mode === 'login' ? (
            <>
              ¿No tienes cuenta?{' '}
              <button
                type="button"
                className="auth-switch-link"
                onClick={() => {
                  setMode('register');
                  setNotice(null);
                }}
              >
                Crea una
              </button>
            </>
          ) : (
            <>
              ¿Ya tienes cuenta?{' '}
              <button
                type="button"
                className="auth-switch-link"
                onClick={() => {
                  setMode('login');
                  setNotice(null);
                }}
              >
                Inicia sesión
              </button>
            </>
          )}
        </p>
        </div>

        <p className="auth-legal">
          Al continuar, aceptas los{' '}
          <Link to="/terminos" target="_blank" rel="noopener">
            Términos y Condiciones
          </Link>{' '}
          y el{' '}
          <Link to="/privacidad" target="_blank" rel="noopener">
            Aviso de privacidad
          </Link>
          .
        </p>

        {DEMO_ENABLED && (
          <p className="auth-demo">
            <button type="button" className="auth-demo-btn" onClick={handleDemo}>
              Probar con datos de ejemplo
            </button>
          </p>
        )}
      </div>
    </main>
  );
}
