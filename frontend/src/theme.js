/* SocioPlus — núcleo del sistema de temas (dic 2026).
   Temas explícitos: 'auto' (sigue al sistema), 'light' y 'dark'.
   El tema elegido persiste en localStorage ('socioplus-theme') y se
   aplica como `data-theme` en <html>; el CSS (index.css) resuelve
   los tokens --sp-* según ese atributo. En 'auto' el sistema se
   sigue con matchMedia('(prefers-color-scheme: dark)') y los cambios
   del sistema se propagan sin recargar la página.
   Cada cambio (manual o del sistema en 'auto') dispara el evento
   'socioplus-theme' en window, con detail { theme, resolved }, para
   que los componentes que leen el tema resuelto (p. ej. la dona del
   panel) se actualicen. Sin recarga de página en ningún caso. */

export const THEME_OPTIONS = [
  { value: 'auto', label: 'Automático' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Oscuro' }
];

const STORAGE_KEY = 'socioplus-theme';
const THEME_EVENT = 'socioplus-theme';

function isValidTheme(value) {
  return value === 'auto' || value === 'light' || value === 'dark';
}

function systemPrefersDark() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  );
}

/* Tema guardado; cualquier valor ausente o inválido es 'auto'. */
export function getStoredTheme() {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return isValidTheme(stored) ? stored : 'auto';
  } catch {
    return 'auto';
  }
}

/* Tema resuelto a 'light' | 'dark'. En 'auto' manda el sistema. */
export function getResolvedTheme(theme = getStoredTheme()) {
  if (theme === 'dark') return 'dark';
  if (theme === 'light') return 'light';
  return systemPrefersDark() ? 'dark' : 'light';
}

/* Seguidor del sistema: solo activo en 'auto'. El CSS ya resuelve los
   valores oscuros con [data-theme='auto'] + la media query; aquí solo
   avisamos a los componentes que lean el tema resuelto. */
let systemMedia = null;
let systemHandler = null;

function stopSystemListener() {
  if (systemMedia && systemHandler) {
    if (typeof systemMedia.removeEventListener === 'function') {
      systemMedia.removeEventListener('change', systemHandler);
    } else if (typeof systemMedia.removeListener === 'function') {
      systemMedia.removeListener(systemHandler);
    }
  }
  systemMedia = null;
  systemHandler = null;
}

function startSystemListener() {
  stopSystemListener();
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
  systemMedia = window.matchMedia('(prefers-color-scheme: dark)');
  systemHandler = () => {
    window.dispatchEvent(
      new CustomEvent(THEME_EVENT, {
        detail: { theme: 'auto', resolved: getResolvedTheme('auto') }
      })
    );
  };
  if (typeof systemMedia.addEventListener === 'function') {
    systemMedia.addEventListener('change', systemHandler);
  } else if (typeof systemMedia.addListener === 'function') {
    systemMedia.addListener(systemHandler);
  }
}

/* Aplica el tema al documento (sin disparar el evento; lo dispara
   setTheme o el seguidor del sistema). */
export function applyTheme(theme = getStoredTheme()) {
  const value = isValidTheme(theme) ? theme : 'auto';
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = value;
  }
  if (value === 'auto') startSystemListener();
  else stopSystemListener();
  return value;
}

/* Guarda, aplica y anuncia el cambio de tema. */
export function setTheme(theme) {
  const value = isValidTheme(theme) ? theme : 'auto';
  try {
    window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    /* Sin almacenamiento (p. ej. modo privado): el tema se aplica
       igual en esta sesión, solo no persiste. */
  }
  applyTheme(value);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(THEME_EVENT, {
        detail: { theme: value, resolved: getResolvedTheme(value) }
      })
    );
  }
  return value;
}
