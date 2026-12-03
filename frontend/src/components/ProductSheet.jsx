import { useEffect, useRef, useState } from 'react';
import { formatDateShort, formatMoney } from '../dashboardPayload.js';

const TICKETS_INICIALES = 5;

export default function ProductSheet({ product, onClose, onNavigateLevel }) {
  const asideRef = useRef(null);
  const prevFocusRef = useRef(null);
  const [showAllTickets, setShowAllTickets] = useState(false);

  /* Enfoca el cierre al abrir y devuelve el foco al elemento previo al cerrar. */
  useEffect(() => {
    prevFocusRef.current = document.activeElement;
    asideRef.current?.querySelector('[data-cerrar]')?.focus();
    return () => {
      if (prevFocusRef.current && typeof prevFocusRef.current.focus === 'function') {
        prevFocusRef.current.focus();
      }
    };
  }, []);

  /* Escape cierra; Tab queda atrapado dentro de la ficha; en móvil se bloquea
     el desplazamiento del fondo (en ≥1280 la ficha desplaza el contenido y no tapa). */
  useEffect(() => {
    const lockScroll = !window.matchMedia('(min-width: 1280px)').matches;
    const prevOverflow = document.body.style.overflow;
    if (lockScroll) document.body.style.overflow = 'hidden';

    function onKeyDown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !asideRef.current) return;
      const focusables = [...asideRef.current.querySelectorAll(
        'button, a[href], select, input, [tabindex]:not([tabindex="-1"])',
      )].filter((el) => !el.disabled);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  const occurrences = product.occurrences || [];
  const shownTickets = showAllTickets ? occurrences : occurrences.slice(0, TICKETS_INICIALES);
  const route = [product.departamento, product.categoria, product.marca].filter(Boolean);

  return (
    <>
      <div
        className="product-sheet-fondo"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        ref={asideRef}
        className="product-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ficha-titulo"
      >
        <div className="product-sheet-encabezado">
          <button
            type="button"
            className="btn-text product-sheet-cerrar"
            data-cerrar
            onClick={onClose}
          >
            ← Cerrar
          </button>
          <span className="product-sheet-titulo-corto" aria-hidden="true">
            {product.descripcion}
          </span>
        </div>

        <div className="product-sheet-cuerpo">
          <h2 id="ficha-titulo">{product.descripcion}</h2>

          {product.marca && (
            <p>
              <span className="chip product-sheet-marca">{product.marca}</span>
            </p>
          )}

          <nav className="product-sheet-ruta" aria-label="Ruta del producto">
            {route.map((tramo, i) => (
              <span key={tramo}>
                {i > 0 && <span aria-hidden="true"> › </span>}
                <button
                  type="button"
                  className="product-sheet-ruta-enlace"
                  onClick={() => onNavigateLevel(route.slice(0, i + 1))}
                >
                  {tramo}
                </button>
              </span>
            ))}
          </nav>

          <div className="product-sheet-precio">
            <p className="product-sheet-etiqueta">Último precio visto</p>
            <p className="product-sheet-cifra money">{formatMoney(product.lastPrice)}</p>
            <p className="muted">
              Visto el {formatDateShort(product.lastSeenFecha)} en el ticket #{product.lastSeenTicketId}
            </p>
          </div>

          <h3>Tickets donde apareció</h3>
          <ul className="product-sheet-tickets">
            {shownTickets.map((o) => (
              <li key={`${o.ticket_id}-${o.fecha}`} className="product-sheet-ticket">
                <span className="product-sheet-ticket-id">
                  Ticket #{o.ticket_id}
                  <span className="product-sheet-ticket-fecha">{formatDateShort(o.fecha)}</span>
                </span>
                <span className="product-sheet-ticket-detalle">
                  {o.cantidad} {o.cantidad === 1 ? 'unidad' : 'unidades'} ·{' '}
                  <span className="money">{formatMoney(o.precio_unitario)}</span> c/u
                </span>
              </li>
            ))}
          </ul>
          {occurrences.length > TICKETS_INICIALES && !showAllTickets && (
            <button
              type="button"
              className="btn-secondary btn-block"
              onClick={() => setShowAllTickets(true)}
            >
              Ver todos
            </button>
          )}

          <p className="product-sheet-codigo">Código del artículo: {product.codigo}</p>
        </div>
      </aside>
    </>
  );
}
