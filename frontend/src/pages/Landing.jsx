import { Link } from 'react-router-dom';
import RewardCard from '../components/RewardCard.jsx';
import MilestoneIcon from '../components/MilestoneIcon.jsx';
import Logo from '../components/Logo.jsx';
import { APP_NAME } from '../config.js';

const ICON_RECEIPT = (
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

const ICON_CHECK = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M12 2l7 3v6c0 5-3.5 9-7 10-3.5-1-7-5-7-10V5l7-3z" />
    <path d="M8.5 12l2.5 2.5 4.5-5" />
  </svg>
);

const ICON_CAMERA = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M4 8h3l2-3h6l2 3h3v11H4V8z" />
    <circle cx="12" cy="13" r="3.5" />
  </svg>
);

const ICON_FILE = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M6 2h8l5 5v15H6V2z" />
    <path d="M14 2v5h5" />
    <line x1="9" y1="13" x2="15" y2="13" />
    <line x1="9" y1="17" x2="15" y2="17" />
  </svg>
);

const ICON_X = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <line x1="9" y1="9" x2="15" y2="15" />
    <line x1="15" y1="9" x2="9" y2="15" />
  </svg>
);

export default function Landing() {
  const loggedIn = Boolean(localStorage.getItem('token'));

  return (
    <div className="landing">
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <header className="landing-header">
        <div className="landing-header-inner">
          <Link to="/" className="logo" aria-label={`${APP_NAME}, ir al inicio`}>
            <Logo expandable />
          </Link>
          <nav className="landing-nav" aria-label="Secciones">
            <a href="#que-es">Qué es SocioPlus</a>
            <a href="#como-funciona">Cómo funciona</a>
            <a href="#planes">Planes</a>
            <a href="#preguntas">FAQ</a>
          </nav>
          <div className="landing-actions">
            {loggedIn ? (
              <Link className="btn" to="/panel">
                Ir a mi panel
              </Link>
            ) : (
              <>
                <Link className="btn btn-secondary" to="/login">
                  Iniciar sesión
                </Link>
                <Link className="btn" to="/login">
                  Empezar gratis
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="landing-main" id="contenido">
        {/* 2.2 Hero */}
        <section className="landing-section" aria-labelledby="hero-titulo">
          <div className="hero-grid">
            <div>
              <p className="landing-eyebrow">Seguimiento de tu recompensa</p>
              <h1 className="hero-title" id="hero-titulo">
                Descubre si tu membresía Ejecutiva se paga sola.
              </h1>
              <p className="hero-subtitle">
                Registra tus tickets por foto o con el XML de tu factura y sigue, en tiempo real,
                cuánto llevas de recompensa y cuánto te falta para recuperar tu membresía.
              </p>
              <div className="hero-ctas">
                <Link className="btn btn-lg" to="/login">
                  Empezar gratis
                </Link>
                <a className="btn btn-secondary btn-lg" href="#como-funciona">
                  Ver cómo funciona
                </a>
              </div>
              <p className="hero-microcopy">Plan Gratis sin costo: hasta 3 tickets al mes.</p>
            </div>
            <div>
              <RewardCard reward={835} chip="Ejemplo ilustrativo" />
            </div>
          </div>
        </section>

        {/* 2.3 Qué es SocioPlus */}
        <section className="landing-section que-es" id="que-es" aria-labelledby="que-es-titulo">
          <div className="que-es-inner">
            <h2 id="que-es-titulo">Qué es SocioPlus</h2>
            <p className="que-es-def">
              Una herramienta independiente que sigue tu recompensa y te dice{' '}
              <span className="que-es-def-hl">si tu membresía se paga sola</span>.
            </p>
            <ol className="que-es-steps">
              <li className="que-es-step">
                <span className="que-es-num" aria-hidden="true">
                  1
                </span>
                <div className="que-es-step-text">
                  <h3>Registra tus compras</h3>
                  <p>Sube la foto de tu ticket o el XML de tu factura.</p>
                </div>
              </li>
              <li className="que-es-step">
                <span className="que-es-num" aria-hidden="true">
                  2
                </span>
                <div className="que-es-step-text">
                  <h3>Mira cuánto llevas</h3>
                  <p>Tu recompensa acumulada se actualiza en tiempo real.</p>
                </div>
              </li>
              <li className="que-es-step">
                <span className="que-es-num" aria-hidden="true">
                  3
                </span>
                <div className="que-es-step-text">
                  <h3>Sabe cuánto te falta</h3>
                  <p>Te mostramos lo que falta para recuperar tu membresía.</p>
                </div>
              </li>
            </ol>
            <a className="btn que-es-cta" href="#">
              Registrar un ticket
            </a>
          </div>
        </section>

        {/* 2.3 Tres beneficios */}
        <section className="landing-section" aria-labelledby="beneficios-titulo">
          <h2 id="beneficios-titulo">Lo que obtienes con SocioPlus</h2>
          <div className="benefit-grid">
            <div className="card">
              <div className="benefit-icon">{ICON_RECEIPT}</div>
              <h3>Tu recompensa, al día</h3>
              <p className="muted">
                Ve cuánto llevas acumulado sin esperar a que termine el año.
              </p>
            </div>
            <div className="card">
              <div className="benefit-icon">{ICON_CHART}</div>
              <h3>Tu punto de equilibrio, claro</h3>
              <p className="muted">
                Sabes cuánto debes comprar para cubrir la diferencia y recuperar tu membresía.
              </p>
            </div>
            <div className="card">
              <div className="benefit-icon">{ICON_CHECK}</div>
              <h3>Sabes qué cuenta y qué no</h3>
              <p className="muted">
                Gasolina, seguros y el pago de la membresía quedan fuera, y la app te lo dice.
              </p>
            </div>
          </div>
        </section>

        {/* 2.4 Punto de equilibrio */}
        <section className="landing-section equilibrio" aria-labelledby="equilibrio-titulo">
          <h2 id="equilibrio-titulo">Gasta $60,000 al año y recupera tu membresía</h2>
          <p className="eq-intro">Ganas el 2% de tus compras elegibles netas.</p>
          <p className="eq-intro-sec">
            Compras elegibles netas: tus compras menos devoluciones y cancelaciones.
          </p>
          <div className="card">
            <div className="eq-bar" aria-hidden="true">
              <div className="eq-bar-track">
                <span className="eq-bar-node" style={{ left: '50%' }}>
                  <MilestoneIcon achieved={false} />
                </span>
                <span className="eq-bar-node" style={{ left: '100%' }}>
                  <MilestoneIcon achieved={false} />
                </span>
              </div>
            </div>
            <ul className="eq-goals">
              <li className="eq-goal">
                <span className="eq-goal-icon" aria-hidden="true">
                  <MilestoneIcon achieved={false} />
                </span>
                <span className="eq-goal-text">
                  <span className="eq-goal-title">Cubres la diferencia con la Dorada</span>
                  <span className="eq-goal-sub">$2,500 al mes en compras</span>
                </span>
                <span className="eq-goal-amount money">$30,000</span>
              </li>
              <li className="eq-goal">
                <span className="eq-goal-icon" aria-hidden="true">
                  <MilestoneIcon achieved={false} />
                </span>
                <span className="eq-goal-text">
                  <span className="eq-goal-title">Recuperas los $1,200 de tu membresía</span>
                  <span className="eq-goal-sub">$5,000 al mes en compras</span>
                </span>
                <span className="eq-goal-amount money">$60,000</span>
              </li>
            </ul>
            <p className="eq-cap">
              Tope de recompensa: $10,000 al año, que equivale a $500,000 en compras.
            </p>
          </div>
          <div className="compare-table-wrap">
            <table className="compare-table">
              <thead>
                <tr>
                  <th scope="col">Membresía</th>
                  <th scope="col">Costo anual</th>
                  <th scope="col">Recompensa</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Dorada</td>
                  <td className="money">$600</td>
                  <td>Sin recompensa</td>
                </tr>
                <tr>
                  <td>Ejecutiva</td>
                  <td className="money">$1,200</td>
                  <td>2% de tus compras elegibles</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            <Link className="btn eq-cta" to="/simulador">
              Calcula tu recompensa
            </Link>
          </p>
        </section>

        {/* 2.5 Cómo funciona */}
        <section className="landing-section" id="como-funciona" aria-labelledby="como-titulo">
          <h2 id="como-titulo">Cómo funciona</h2>
          <div className="steps-grid">
            <div className="card">
              <div className="step-number">1</div>
              <h3>Sube tu ticket</h3>
              <p className="muted">Toma una foto o sube el XML de tu factura electrónica.</p>
            </div>
            <div className="card">
              <div className="step-number">2</div>
              <h3>Calculamos tu recompensa</h3>
              <p className="muted">Sumamos tus compras elegibles y calculamos tu recompensa.</p>
            </div>
            <div className="card">
              <div className="step-number">3</div>
              <h3>Sigue tu avance</h3>
              <p className="muted">
                Mira cuánto llevas y cuánto te falta para recuperar tu membresía.
              </p>
            </div>
          </div>
        </section>

        {/* 2.6 Qué cuenta y qué no */}
        <section className="landing-section" aria-labelledby="cuenta-titulo">
          <h2 id="cuenta-titulo">Qué cuenta y qué no</h2>
          <div className="two-col">
            <div className="card">
              <h3>Cuenta</h3>
              <ul className="check-list">
                <li>
                  {ICON_CHECK}
                  <span>Compras elegibles, antes de impuestos.</span>
                </li>
              </ul>
            </div>
            <div className="card">
              <h3>No cuenta</h3>
              <ul className="check-list">
                <li>
                  {ICON_X}
                  <span>Gasolina, seguros y el pago de la membresía.</span>
                </li>
              </ul>
            </div>
          </div>
          <p className="muted">
            El plan Gratis usa una estimación general de recompensa. Los planes de pago excluyen
            lo que no es elegible y el IVA para darte el cálculo exacto.
          </p>
        </section>

        {/* 2.7 Foto o XML */}
        <section className="landing-section" aria-labelledby="captura-titulo">
          <h2 id="captura-titulo">Foto o XML, tú eliges cómo registrar</h2>
          <div className="two-col">
            <div className="card">
              <div className="benefit-icon">{ICON_CAMERA}</div>
              <h3>Foto del ticket</h3>
              <p className="muted">
                Toma una foto o captura tu recibo digital. Leemos el ticket desde tu navegador.
              </p>
              <p>
                <span className="chip">Ideal cuando no facturaste</span>
              </p>
            </div>
            <div className="card">
              <div className="benefit-icon">{ICON_FILE}</div>
              <h3>Factura XML (CFDI)</h3>
              <p className="muted">
                Sube el XML de tu factura electrónica. Ya trae tus conceptos ordenados, sin
                adivinar nada.
              </p>
              <p>
                <span className="chip">Ideal cuando ya tienes tu factura</span>
              </p>
            </div>
          </div>
        </section>

        {/* 2.8 Planes */}
        <section className="landing-section" id="planes" aria-labelledby="planes-titulo">
          <h2 id="planes-titulo">Planes</h2>
          <div className="plan-grid">
            <div className="card plan-card">
              <p>
                <span className="chip">Recomendado para empezar</span>
              </p>
              <h3>Gratis</h3>
              <p className="plan-price money">$0</p>
              <ul className="plan-features">
                <li>Hasta 3 tickets al mes</li>
                <li>Estimación general de recompensa</li>
                <li>Historial de 30 días</li>
                <li>1 tarjeta</li>
              </ul>
              <Link className="btn btn-block" to="/login">
                Empezar gratis
              </Link>
            </div>
            <div className="card plan-card featured">
              <h3>$199 al año</h3>
              <p className="plan-price money">$199</p>
              <ul className="plan-features">
                <li>Tickets ilimitados</li>
                <li>Cálculo exacto, sin no elegibles ni IVA</li>
                <li>Historial anual, con gráficas por categoría</li>
                <li>1 tarjeta</li>
              </ul>
              <button type="button" className="btn btn-block" disabled>
                Próximamente
              </button>
            </div>
            <div className="card plan-card">
              <h3>$299 al año</h3>
              <p className="plan-price money">$299</p>
              <ul className="plan-features">
                <li>Tickets ilimitados</li>
                <li>Todo lo del plan de $199</li>
                <li>Historial multi-año</li>
                <li>Respaldo de IA en tickets borrosos</li>
                <li>Alertas hacia el tope de $10,000</li>
                <li>Exportación a Excel/CSV</li>
                <li>Hasta 2 tarjetas</li>
              </ul>
              <button type="button" className="btn btn-block" disabled>
                Próximamente
              </button>
            </div>
          </div>
        </section>

        {/* 2.9 Preguntas frecuentes */}
        <section className="landing-section" id="preguntas" aria-labelledby="faq-titulo">
          <h2 id="faq-titulo">Preguntas frecuentes</h2>
          <div className="faq-list">
            <details>
              <summary>¿SocioPlus es una app oficial de la tienda?</summary>
              <div>
                No. SocioPlus es una herramienta independiente. No es oficial ni está afiliada ni
                respaldada por ninguna tienda o cadena comercial.
              </div>
            </details>
            <details>
              <summary>¿Qué compras cuentan para la recompensa?</summary>
              <div>
                Las compras elegibles, antes de impuestos. No cuentan gasolina, seguros ni el
                pago de la membresía.
              </div>
            </details>
            <details>
              <summary>¿Cuál es el tope de la recompensa?</summary>
              <div>$10,000 al año.</div>
            </details>
            <details>
              <summary>¿Cómo leen mi ticket?</summary>
              <div>
                Si subes una foto, el reconocimiento de texto se hace en tu navegador. Si subes
                el XML de tu factura, los conceptos ya vienen estructurados.
              </div>
            </details>
            <details>
              <summary>¿Qué diferencia hay entre estimación y cálculo exacto?</summary>
              <div>
                La estimación es un cálculo general sobre tu gasto. El cálculo exacto excluye lo
                no elegible y el IVA concepto por concepto.
              </div>
            </details>
            <details>
              <summary>¿Cómo manejan mis datos?</summary>
              <div>
                Consulta nuestro <Link to="/privacidad">Aviso de privacidad</Link>.
              </div>
            </details>
          </div>
        </section>

        {/* 2.10 CTA final */}
        <section className="landing-section" aria-labelledby="cta-titulo">
          <div className="card card-hero" style={{ textAlign: 'center' }}>
            <h2 id="cta-titulo">Empieza con tu próximo ticket.</h2>
            <p>Crea tu cuenta gratis y empieza a seguir tu recompensa.</p>
            <div className="hero-ctas" style={{ justifyContent: 'center' }}>
              <Link className="btn btn-lg" to="/login">
                Empezar gratis
              </Link>
              <a className="btn btn-secondary btn-lg" href="#planes">
                Ver planes
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-footer-inner">
          <Logo />
          <nav aria-label="Enlaces legales">
            <Link to="/terminos">Términos y Condiciones</Link>
            <Link to="/privacidad">Aviso de privacidad</Link>
          </nav>
          <p>
            SocioPlus es una herramienta independiente. No es oficial ni está afiliada,
            patrocinada o respaldada por ninguna tienda o cadena comercial. Los cálculos son
            estimaciones informativas; confirma las condiciones vigentes de tu membresía con tu
            tienda.
          </p>
        </div>
      </footer>
    </div>
  );
}
