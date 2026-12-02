import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

/* Plantilla compartida de las pantallas legales: índice, resumen en
   lenguaje sencillo, secciones numeradas y botón para volver arriba.
   El contenido legal definitivo debe redactarlo y revisarlo un abogado;
   el texto aquí es un borrador de estructura. */
export default function LegalPage({ title, summaryPoints, sections, crossLink }) {
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > window.innerHeight * 2);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div>
      <header className="landing-header">
        <div className="landing-header-inner">
          <Link to="/" className="logo" aria-label="SocioPlus, ir al inicio">
            Socio<span className="logo-plus">Plus</span>
          </Link>
          <div className="landing-actions">
            <Link className="btn btn-secondary" to="/login">
              Iniciar sesión
            </Link>
          </div>
        </div>
      </header>

      <main className="legal-page">
        <h1>{title}</h1>
        <p className="muted">Versión 1.0 · Última actualización: 1 de diciembre de 2026</p>

        <div className="legal-summary">
          <h2>En pocas palabras</h2>
          <ul>
            {summaryPoints.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <p className="muted" style={{ marginBottom: 0 }}>
            Este resumen es solo una guía. El documento completo es el que aplica.
          </p>
        </div>

        <p className="notice notice-warning" role="note">
          <span>
            Contenido legal en revisión: este texto es un borrador de estructura. El texto
            definitivo debe redactarlo y revisarlo un abogado antes del lanzamiento.
          </span>
        </p>

        <div className="legal-layout">
          <aside className="legal-index">
            <details open>
              <summary>En esta página</summary>
              <nav aria-label="Índice del documento">
                {sections.map((s, i) => (
                  <a key={s.id} href={`#${s.id}`}>
                    {i + 1}. {s.title}
                  </a>
                ))}
              </nav>
            </details>
          </aside>

          <article className="legal-doc">
            {sections.map((s, i) => (
              <section key={s.id} aria-labelledby={s.id}>
                <h2 id={s.id}>
                  {i + 1}. {s.title}
                </h2>
                {s.body}
              </section>
            ))}
            <p>
              <Link to={crossLink.to}>{crossLink.label}</Link>
            </p>
          </article>
        </div>
      </main>

      {showTop && (
        <button
          type="button"
          className="btn btn-secondary back-to-top"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          Volver arriba
        </button>
      )}
    </div>
  );
}
