/* Logotipo oficial de SocioPlus (SVG, dic 2026).
   Versión horizontal a color sobre fondos claros y versión reverso
   (blanca con acento rojo claro) sobre fondos oscuros; el cambio sigue
   el tema del sistema (prefers-color-scheme), igual que el resto de la
   app. El kit completo (símbolo, vertical, app, grises, negro, blanco)
   vive en public/logos/. Las rutas respetan la base de Vite
   ('/socioplus/' en GitHub Pages, '/' en desarrollo).
   Con expandable, el nav muestra solo el icono y al pasar el cursor
   (o al enfocar el enlace) despliega el logo completo con animación. */
import { APP_NAME } from '../config.js';
const BASE = import.meta.env.BASE_URL;

const VARIANTS = {
  horizontal: {
    light: 'logo-horizontal-color.svg',
    dark: 'logo-horizontal-color-reverso.svg',
    width: 402,
    height: 100
  },
  vertical: {
    light: 'logo-vertical-color.svg',
    dark: 'logo-vertical-color-reverso.svg',
    width: 360,
    height: 182
  },
  icon: {
    light: 'simbolo-color.svg',
    dark: 'simbolo-color-reverso.svg',
    width: 100,
    height: 100
  }
};

/* Par claro/oscuro de una misma variante: solo uno de los dos se
   muestra, según el tema del sistema (ver .logo-light/.logo-dark). */
function ThemedPair({ variant, alt }) {
  return (
    <>
      <img
        className="logo-light"
        src={`${BASE}logos/${variant.light}`}
        width={variant.width}
        height={variant.height}
        alt={alt}
      />
      <img
        className="logo-dark"
        src={`${BASE}logos/${variant.dark}`}
        width={variant.width}
        height={variant.height}
        alt=""
        aria-hidden="true"
      />
    </>
  );
}

export default function Logo({ variant = 'horizontal', expandable = false, className = '' }) {
  const v = VARIANTS[variant] || VARIANTS.horizontal;
  if (expandable) {
    return (
      <span className={`logo-img logo-img--expandable ${className}`}>
        <span className="logo-icon">
          <ThemedPair variant={VARIANTS.icon} alt={APP_NAME} />
        </span>
        <span className="logo-expand" aria-hidden="true">
          <ThemedPair variant={v} alt="" />
        </span>
      </span>
    );
  }
  return (
    <span className={`logo-img logo-img--${variant} ${className}`}>
      <ThemedPair variant={v} alt={APP_NAME} />
    </span>
  );
}
