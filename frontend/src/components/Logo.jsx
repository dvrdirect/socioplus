/* Logotipo oficial de SocioPlus (SVG, dic 2026).
   Versión horizontal a color sobre fondos claros y versión reverso
   (blanca con acento rojo claro) sobre fondos oscuros; el cambio sigue
   el tema del sistema (prefers-color-scheme), igual que el resto de la
   app. El kit completo (símbolo, vertical, app, grises, negro, blanco)
   vive en public/logos/. Las rutas respetan la base de Vite
   ('/socioplus/' en GitHub Pages, '/' en desarrollo). */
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
  }
};

export default function Logo({ variant = 'horizontal', className = '' }) {
  const v = VARIANTS[variant] || VARIANTS.horizontal;
  return (
    <span className={`logo-img logo-img--${variant} ${className}`}>
      <img
        className="logo-light"
        src={`${BASE}logos/${v.light}`}
        width={v.width}
        height={v.height}
        alt="SocioPlus"
      />
      <img
        className="logo-dark"
        src={`${BASE}logos/${v.dark}`}
        width={v.width}
        height={v.height}
        alt=""
        aria-hidden="true"
      />
    </span>
  );
}
