import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Tesseract from 'tesseract.js';
import api from '../services/api.js';
import Notice from '../components/Notice.jsx';

const DEMO_ENABLED = import.meta.env.VITE_DEMO_MODE === 'true';

// URL del servicio Python que procesa el texto del OCR. En local es
// http://localhost:8000; para el despliegue se fija con
// VITE_OCR_SERVICE_URL al compilar. Si no responde, la revisión pasa a
// captura manual (el ticket se guarda igual).
const OCR_SERVICE_URL =
  import.meta.env.VITE_OCR_SERVICE_URL || 'http://localhost:8000';

// Vía 1 (la más exacta): XML del CFDI — se lee directo, sin OCR.
// Vía 2: foto o captura del recibo digital — OCR en el navegador con Tesseract.js.
// Vía 3: PDF del ticket — TODO: extraer texto con pdf.js en el navegador.

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function toMoney(n) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(
    Number(n) || 0
  );
}

function todayDDMMYYYY() {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

// "DD/MM/YYYY" -> "YYYY-MM-DD" (para <input type="date">).
function toInputDate(fecha) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(fecha || '').trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
}

// "YYYY-MM-DD" -> "DD/MM/YYYY".
function fromInputDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || '').trim());
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

// "DD/MM/YYYY" -> ISO para el backend; hoy si no hay fecha válida.
function toISODate(fecha) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(fecha || '').trim());
  if (m) {
    const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return new Date().toISOString();
}

// Manda el texto del OCR al servicio Python; null si no responde.
async function parseOcrText(text) {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    const res = await fetch(`${OCR_SERVICE_URL}/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ocr_text: text }),
      signal: ctrl.signal
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

// Construye el estado de revisión desde la respuesta del servicio.
// Sin respuesta (servicio caído o sin configurar): revisión manual vacía.
function buildReview(parsed) {
  if (!parsed || !parsed.ticket) {
    return {
      fecha: todayDDMMYYYY(),
      ticketId: '',
      subtotal: 0,
      iva: 0,
      total: 0,
      items: [],
      cashback: null,
      serviceOk: false
    };
  }
  const t = parsed.ticket;
  return {
    fecha: t.fecha || todayDDMMYYYY(),
    ticketId: t.ticket_id || '',
    subtotal: round2(t.subtotal || 0),
    iva: round2(t.iva || 0),
    total: round2(t.total || 0),
    items: (t.articulos || []).map((a) => ({
      descripcion: a.descripcion || '',
      cantidad: a.cantidad || 1,
      precioUnitario: round2(a.precio_unitario || 0),
      importe: round2(a.importe || 0),
      elegible: a.elegible !== false,
      categoria: a.categoria
        ? `${a.categoria.departamento} / ${a.categoria.categoria} / ${a.categoria.marca}`
        : ''
    })),
    cashback: parsed.payload?.membresia_y_cashback?.cashback_generado ?? null,
    serviceOk: true
  };
}

export default function Tickets() {
  const [tickets, setTickets] = useState([]);
  const [mode, setMode] = useState('foto'); // 'foto' | 'xml'
  const [step, setStep] = useState(0); // 0 inactivo, 1 subiendo, 2 leyendo, 3 calculando, 4 listo
  const [status, setStatus] = useState('');
  const [ocrText, setOcrText] = useState('');
  const [review, setReview] = useState(null); // revisión editable del ticket
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null); // { text, actions: 'foto' | null }
  const [success, setSuccess] = useState(null); // { total }
  const [dragging, setDragging] = useState(false);
  const photoInput = useRef(null);
  const cameraInput = useRef(null);
  const xmlInput = useRef(null);

  const isDemo =
    DEMO_ENABLED &&
    typeof window !== 'undefined' &&
    window.localStorage.getItem('demo') === '1';

  function load() {
    api
      .get('/tickets')
      .then(({ data }) => setTickets(data))
      .catch(() => setTickets([]));
  }

  useEffect(load, []);

  function resetState() {
    setStep(0);
    setStatus('');
    setOcrText('');
    setReview(null);
    setSaving(false);
    setError(null);
    setSuccess(null);
  }

  function isImage(file) {
    return file.type.startsWith('image/');
  }

  function isXml(file) {
    return file.name.toLowerCase().endsWith('.xml') || file.type === 'text/xml';
  }

  async function handleFile(file) {
    if (!file) return;
    resetState();
    if (!isImage(file) && !isXml(file)) {
      setError({ text: 'Solo puedes subir imágenes o archivos XML.', actions: null });
      return;
    }
    setStep(1);
    setStatus('Subiendo archivo…');
    try {
      if (isXml(file)) {
        setStep(2);
        setStatus('Leyendo tu ticket…');
        const text = await file.text();
        const doc = new DOMParser().parseFromString(text, 'text/xml');
        const conceptos = [...doc.getElementsByTagName('Concepto')].map((c) => ({
          description: c.getAttribute('Descripcion') || '',
          quantity: Number(c.getAttribute('Cantidad') || 1),
          unitPrice: Number(c.getAttribute('ValorUnitario') || 0),
          amount: Number(c.getAttribute('Importe') || 0)
        }));
        const comprobante = doc.getElementsByTagName('Comprobante')[0];
        if (!comprobante || conceptos.length === 0) {
          throw new Error('xml-invalido');
        }
        const total = Number(comprobante.getAttribute('Total') || 0);
        const subtotal = Number(comprobante.getAttribute('SubTotal') || 0);
        setStep(3);
        setStatus('Calculando tu recompensa…');
        await api.post('/tickets', {
          date: comprobante.getAttribute('Fecha') || new Date().toISOString(),
          total,
          subtotal,
          eligibleAmount: subtotal,
          items: conceptos,
          source: 'xml'
        });
        setStep(4);
        setSuccess({ total });
        setStatus('Listo: ticket agregado.');
        load();
      } else {
        setStep(2);
        setStatus('Leyendo tu ticket…');
        const { data } = await Tesseract.recognize(file, 'spa');
        if (!data.text || !data.text.trim()) {
          throw new Error('ocr-vacio');
        }
        setOcrText(data.text);
        setStep(3);
        setStatus('Extrayendo los datos del ticket…');
        const parsed = await parseOcrText(data.text);
        setReview(buildReview(parsed));
        setStep(0);
        setStatus(
          parsed
            ? 'Revisa los datos antes de guardar.'
            : 'No se pudo contactar el servicio de lectura. Captura los datos a mano.'
        );
      }
    } catch (err) {
      setStep(0);
      if (err && err.message === 'xml-invalido') {
        setError({
          text: 'Este archivo no parece una factura electrónica válida. Revisa que sea el XML del CFDI.',
          actions: null
        });
      } else {
        setError({
          text: 'No pudimos leer el ticket. Toma otra foto con buena luz y el ticket bien plano, o sube el XML de tu factura.',
          actions: 'foto'
        });
      }
    }
  }

  function onDrop(e) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) handleFile(file);
  }

  // --- Revisión editable del ticket (vía foto) ---

  function updateReview(patch) {
    setReview((r) => (r ? { ...r, ...patch } : r));
  }

  function updateReviewItem(index, patch) {
    setReview((r) => {
      if (!r) return r;
      const items = r.items.map((it, i) => (i === index ? { ...it, ...patch } : it));
      return { ...r, items };
    });
  }

  function addReviewItem() {
    setReview((r) =>
      r
        ? {
            ...r,
            items: [
              ...r.items,
              {
                descripcion: '',
                cantidad: 1,
                precioUnitario: 0,
                importe: 0,
                elegible: true,
                categoria: ''
              }
            ]
          }
        : r
    );
  }

  function removeReviewItem(index) {
    setReview((r) => (r ? { ...r, items: r.items.filter((_, i) => i !== index) } : r));
  }

  // Pone subtotal = suma de artículos y total = subtotal + IVA.
  function adjustTotals() {
    setReview((r) => {
      if (!r) return r;
      const subtotal = round2(
        r.items.reduce((s, it) => s + (Number(it.importe) || 0), 0)
      );
      return { ...r, subtotal, total: round2(subtotal + (Number(r.iva) || 0)) };
    });
  }

  async function saveReview() {
    if (!review || saving) return;
    const items = review.items
      .filter(
        (it) => String(it.descripcion || '').trim() !== '' || (Number(it.importe) || 0) > 0
      )
      .map((it) => {
        const cantidad = Math.max(1, Math.round(Number(it.cantidad) || 1));
        const importe = round2(it.importe);
        return {
          description: String(it.descripcion || '').trim(),
          quantity: cantidad,
          unitPrice: round2(importe / cantidad),
          amount: importe,
          elegible: it.elegible !== false
        };
      });
    // Monto elegible: suma de importes de artículos elegibles (sin IVA).
    const eligibleAmount = round2(
      items.filter((it) => it.elegible).reduce((s, it) => s + it.amount, 0)
    );
    const total = round2(review.total);
    setSaving(true);
    setError(null);
    try {
      await api.post('/tickets', {
        date: toISODate(review.fecha),
        total,
        subtotal: round2(review.subtotal),
        eligibleAmount,
        items,
        source: 'foto'
      });
      setReview(null);
      setOcrText('');
      setStep(4);
      setSuccess({ total });
      setStatus('Listo: ticket agregado.');
      load();
    } catch {
      setError({
        text: 'No se pudo guardar el ticket. Revisa tu conexión e inténtalo de nuevo.',
        actions: null
      });
    } finally {
      setSaving(false);
    }
  }

  // Validación de la revisión: los artículos deben sumar el subtotal y
  // subtotal + IVA debe dar el total (tolerancia de 1 centavo). Es un
  // aviso, no un bloqueo: se puede guardar con los números corregidos
  // a mano.
  const sumaArticulos = review
    ? round2(review.items.reduce((s, it) => s + (Number(it.importe) || 0), 0))
    : 0;
  const diffArticulos = review
    ? round2(sumaArticulos - (Number(review.subtotal) || 0))
    : 0;
  const diffTotal = review
    ? round2(
        (Number(review.subtotal) || 0) + (Number(review.iva) || 0) - (Number(review.total) || 0)
      )
    : 0;
  const descuadraArticulos =
    !!review && review.items.length > 0 && Math.abs(diffArticulos) > 0.01;
  const descuadraTotal = !!review && Math.abs(diffTotal) > 0.01;

  const steps = [
    'Subiendo archivo…',
    'Leyendo tu ticket…',
    'Calculando tu recompensa…',
    'Listo: ticket agregado.'
  ];

  return (
    <div>
      <h1>Mis tickets</h1>

      <div className="segmented" role="group" aria-label="Tipo de archivo">
        <button
          type="button"
          aria-pressed={mode === 'foto'}
          onClick={() => {
            setMode('foto');
            resetState();
          }}
        >
          Foto o captura
        </button>
        <button
          type="button"
          aria-pressed={mode === 'xml'}
          onClick={() => {
            setMode('xml');
            resetState();
          }}
        >
          Factura XML (CFDI)
        </button>
      </div>

      <div className="card">
        <div
          className={`drop-zone${dragging ? ' dragging' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          {mode === 'foto' ? (
            <>
              <p>Sube la foto del ticket o la captura de tu recibo digital.</p>
              <p>
                <button type="button" onClick={() => cameraInput.current.click()}>
                  Tomar foto
                </button>{' '}
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => photoInput.current.click()}
                >
                  Elegir de la galería
                </button>
              </p>
              <p className="muted">También puedes arrastrar la imagen aquí.</p>
            </>
          ) : (
            <>
              <p>Sube el XML de tu factura electrónica.</p>
              <p className="muted">Es la factura electrónica en formato XML.</p>
              <p>
                <button type="button" onClick={() => xmlInput.current.click()}>
                  Elegir archivo XML
                </button>
              </p>
              <p className="muted">También puedes arrastrar el archivo aquí.</p>
            </>
          )}
          <input
            ref={cameraInput}
            type="file"
            accept="image/*"
            capture="environment"
            className="visually-hidden"
            onChange={(e) => handleFile(e.target.files[0])}
          />
          <input
            ref={photoInput}
            type="file"
            accept="image/*"
            className="visually-hidden"
            onChange={(e) => handleFile(e.target.files[0])}
          />
          <input
            ref={xmlInput}
            type="file"
            accept=".xml,text/xml"
            className="visually-hidden"
            onChange={(e) => handleFile(e.target.files[0])}
          />
        </div>

        {step > 0 && (
          <ol className="steps-list" aria-live="polite">
            {steps.map((label, i) => (
              <li
                key={label}
                className={step > i + 1 || step === 4 ? 'done' : step === i + 1 ? 'active' : ''}
              >
                {step > i + 1 || step === 4 ? '✓' : step === i + 1 ? '…' : '·'} {label}
              </li>
            ))}
          </ol>
        )}

        {status && <p aria-live="polite">{status}</p>}

        {error && (
          <Notice variant="error">
            <p>{error.text}</p>
            {error.actions === 'foto' && (
              <p>
                <button type="button" className="btn-secondary" onClick={resetState}>
                  Intentar de nuevo
                </button>{' '}
                <button
                  type="button"
                  className="btn-text"
                  onClick={() => {
                    setMode('xml');
                    resetState();
                  }}
                >
                  Subir XML
                </button>
              </p>
            )}
          </Notice>
        )}

        {success && (
          <Notice variant="success">
            <p>
              Ticket agregado por{' '}
              {new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(
                success.total
              )}
              .
            </p>
            <p>
              <Link to="/panel" state={{ ticketAdded: true }}>
                Ver mi panel
              </Link>
            </p>
          </Notice>
        )}

        {review && (
          <div>
            <h3>Revisa tu ticket antes de guardar</h3>
            {review.ticketId && (
              <p className="muted">Ticket #{review.ticketId}</p>
            )}
            {!review.serviceOk && (
              <Notice variant="warning">
                <p>
                  No se pudo contactar el servicio de lectura, así que captura los datos a
                  mano. El ticket se guarda igual.
                </p>
              </Notice>
            )}
            {review.serviceOk && review.items.length === 0 && (
              <Notice variant="warning">
                <p>
                  No se detectaron artículos en el texto del ticket. Agrega los renglones a
                  mano o captura solo el total.
                </p>
              </Notice>
            )}
            {review.cashback != null && (
              <p className="muted">
                Con este ticket generas {toMoney(review.cashback)} de recompensa (2%).
              </p>
            )}

            <div className="field">
              <label htmlFor="review-fecha">Fecha del ticket</label>
              <input
                id="review-fecha"
                type="date"
                value={toInputDate(review.fecha)}
                onChange={(e) => updateReview({ fecha: fromInputDate(e.target.value) })}
              />
            </div>

            {review.items.length > 0 && (
              <div style={{ overflowX: 'auto' }}>
                <table className="ticket-table">
                  <thead>
                    <tr>
                      <th scope="col">Artículo</th>
                      <th scope="col">Cant.</th>
                      <th scope="col">Importe</th>
                      <th scope="col">Elegible</th>
                      <th scope="col">
                        <span className="visually-hidden">Quitar</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {review.items.map((it, i) => (
                      <tr key={i}>
                        <td>
                          <input
                            type="text"
                            value={it.descripcion}
                            aria-label={`Descripción del artículo ${i + 1}`}
                            onChange={(e) =>
                              updateReviewItem(i, { descripcion: e.target.value })
                            }
                            style={{ minWidth: '140px' }}
                          />
                          {it.categoria && <div className="muted">{it.categoria}</div>}
                        </td>
                        <td>
                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={it.cantidad}
                            aria-label={`Cantidad del artículo ${i + 1}`}
                            onChange={(e) =>
                              updateReviewItem(i, {
                                cantidad: e.target.value === '' ? 1 : Number(e.target.value)
                              })
                            }
                            style={{ width: '64px' }}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={it.importe}
                            aria-label={`Importe del artículo ${i + 1}`}
                            onChange={(e) =>
                              updateReviewItem(i, {
                                importe: e.target.value === '' ? 0 : Number(e.target.value)
                              })
                            }
                            style={{ width: '104px' }}
                          />
                        </td>
                        <td>
                          <input
                            type="checkbox"
                            checked={it.elegible}
                            aria-label={`Elegible para recompensa: ${it.descripcion || `artículo ${i + 1}`}`}
                            onChange={(e) =>
                              updateReviewItem(i, { elegible: e.target.checked })
                            }
                          />
                          <div className="muted">
                            {it.elegible ? 'Elegible' : 'No elegible'}
                          </div>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn-text"
                            aria-label={`Quitar artículo ${i + 1}`}
                            onClick={() => removeReviewItem(i)}
                          >
                            ×
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <p>
              <button type="button" className="btn-secondary" onClick={addReviewItem}>
                Agregar artículo
              </button>
            </p>

            <div className="field">
              <label htmlFor="review-subtotal">Subtotal (sin IVA)</label>
              <input
                id="review-subtotal"
                type="number"
                min="0"
                step="0.01"
                value={review.subtotal}
                onChange={(e) =>
                  updateReview({ subtotal: e.target.value === '' ? 0 : Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label htmlFor="review-iva">IVA</label>
              <input
                id="review-iva"
                type="number"
                min="0"
                step="0.01"
                value={review.iva}
                onChange={(e) =>
                  updateReview({ iva: e.target.value === '' ? 0 : Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label htmlFor="review-total">Total</label>
              <input
                id="review-total"
                type="number"
                min="0"
                step="0.01"
                value={review.total}
                onChange={(e) =>
                  updateReview({ total: e.target.value === '' ? 0 : Number(e.target.value) })
                }
              />
            </div>

            {(descuadraArticulos || descuadraTotal) && (
              <Notice variant="warning">
                <p>Los números no cuadran, revísalos antes de guardar:</p>
                <ul>
                  {descuadraArticulos && (
                    <li>
                      Los artículos suman {toMoney(sumaArticulos)}, pero el subtotal dice{' '}
                      {toMoney(review.subtotal)} (diferencia {toMoney(diffArticulos)}).
                    </li>
                  )}
                  {descuadraTotal && (
                    <li>
                      Subtotal + IVA ({toMoney(review.subtotal + review.iva)}) no da el total (
                      {toMoney(review.total)}).
                    </li>
                  )}
                </ul>
                <p>
                  <button type="button" className="btn-secondary" onClick={adjustTotals}>
                    Ajustar totales a los artículos
                  </button>
                </p>
              </Notice>
            )}

            <p>
              <button type="button" onClick={saveReview} disabled={saving}>
                {saving ? 'Guardando…' : 'Guardar ticket'}
              </button>{' '}
              <button
                type="button"
                className="btn-text"
                onClick={() => {
                  setReview(null);
                  setOcrText('');
                  resetState();
                }}
              >
                Cancelar
              </button>
            </p>

            <details>
              <summary>Texto detectado por el OCR</summary>
              <pre style={{ whiteSpace: 'pre-wrap' }}>{ocrText}</pre>
            </details>
          </div>
        )}
      </div>

      {tickets.length === 0 ? (
        <div className="card" style={{ textAlign: 'center' }}>
          <p>Aún no tienes tickets.</p>
          <p className="muted">Sube tu primer ticket para empezar a seguir tu recompensa.</p>
        </div>
      ) : (
        <>
          <div className="ticket-cards">
            {tickets.map((t) => (
              <div className="card" key={t._id}>
                <div className="ticket-row">
                  <div>
                    <strong>{new Date(t.date).toLocaleDateString('es-MX')}</strong>
                    <br />
                    <span className="chip chip-neutral">{t.source === 'xml' ? 'XML' : 'Foto'}</span>
                  </div>
                  <span className="ticket-total money">
                    {new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(
                      t.total
                    )}
                  </span>
                </div>
              </div>
            ))}
          </div>
          <div className="card ticket-table-wrap">
            <table className="ticket-table">
              <thead>
                <tr>
                  <th scope="col">Fecha</th>
                  <th scope="col">Origen</th>
                  <th scope="col">Total</th>
                </tr>
              </thead>
              <tbody>
                {tickets.map((t) => (
                  <tr key={t._id}>
                    <td>{new Date(t.date).toLocaleDateString('es-MX')}</td>
                    <td>
                      <span className="chip chip-neutral">{t.source === 'xml' ? 'XML' : 'Foto'}</span>
                    </td>
                    <td>
                      {new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(
                        t.total
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {isDemo && <p className="muted">El plan Gratis muestra los últimos 30 días.</p>}
        </>
      )}
    </div>
  );
}
