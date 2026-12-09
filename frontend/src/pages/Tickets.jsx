import { useEffect, useRef, useState } from 'react';
import api from '../services/api.js';
import Notice from '../components/Notice.jsx';
import TicketReview from './TicketReview.jsx';

const DEMO_ENABLED = import.meta.env.VITE_DEMO_MODE === 'true';

// Servicio Python (Document AI + parser). Misma origen por defecto:
// en el despliegue, nginx proxea /ocr-parse al servicio en el puerto
// 8000, así el frontend no depende de la IP de la VM. En desarrollo se
// puede fijar con VITE_OCR_SERVICE_URL al compilar.
const OCR_SERVICE_URL = import.meta.env.VITE_OCR_SERVICE_URL || '';

// Vía 1 (la más exacta): XML del CFDI — se lee directo, sin OCR, y
// desemboca en la misma pantalla de revisión que la foto.
// Vía 2: foto o captura del recibo digital — POST /ocr-parse (Google
// Document AI + reconstrucción de filas + parser). El texto crudo del
// OCR nunca se muestra en pantalla.
// Vía 3: PDF del ticket — TODO: extraer texto con pdf.js en el navegador.

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function todayDDMMYYYY() {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

// Fecha ISO del CFDI ("2026-11-10T18:38:00") -> "DD/MM/YYYY".
function isoToDDMMYYYY(value) {
  const d = new Date(String(value || ''));
  if (Number.isNaN(d.getTime())) return todayDDMMYYYY();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

// Manda la imagen a POST /ocr-parse; null si el servicio no responde.
// Distingue el timeout ({ error: 'timeout' }) de otros fallos: el
// backend se rinde a los 60 s con 504, y el AbortController de 90 s
// cubre el caso en que la red se queda colgada. El que llama muestra
// "Estamos tardando más de lo normal, intenta de nuevo" y conserva
// la foto para reintentarlo con la misma.
async function ocrParse(file) {
  try {
    const form = new FormData();
    form.append('file', file);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 90000);
    const res = await fetch(`${OCR_SERVICE_URL}/ocr-parse`, {
      method: 'POST',
      body: form,
      signal: ctrl.signal
    });
    clearTimeout(timer);
    if (!res.ok) return res.status === 504 ? { error: 'timeout' } : null;
    return await res.json();
  } catch (err) {
    if (err && err.name === 'AbortError') return { error: 'timeout' };
    return null;
  }
}

// Construye el estado de revisión desde la respuesta de /ocr-parse.
function buildReviewFromOcrParse(data) {
  const t = data?.ticket || {};
  const payloadMetas =
    data?.payload?.membresia_y_cashback?.metas || null;
  return {
    source: 'foto',
    serviceOk: true,
    sucursal: t.sucursal || '',
    fecha: t.fecha || todayDDMMYYYY(),
    ticketId: t.ticket_id || '',
    subtotal: round2(t.subtotal || 0),
    iva: round2(t.iva || 0),
    total: round2(t.total || 0),
    descuento: round2(t.descuento || 0),
    articulosImpresos: t.articulos_impresos ?? null,
    items: (t.articulos || []).map((a, i) => ({
      id: `ocr-${i}`,
      codigo: a.codigo || '',
      descripcion: a.descripcion || '',
      cantidad: a.cantidad || 1,
      precioUnitario: round2(a.precio_unitario || 0),
      importe: round2(a.importe || 0),
      elegible: a.elegible !== false,
      categoria: a.categoria
        ? {
            departamento: a.categoria.departamento || '',
            categoria: a.categoria.categoria || '',
            marca: a.categoria.marca || ''
          }
        : null,
      confianza: a.confianza ?? null,
      revisar: a.revisar === true
    })),
    payloadMetas
  };
}

// Construye el estado de revisión desde el XML del CFDI parseado en
// el navegador. Los conceptos del CFDI no traen marca de elegibilidad:
// se marcan elegibles salvo gasolina, seguros y membresía.
function buildReviewFromXml(doc) {
  const conceptos = [...doc.getElementsByTagName('Concepto')];
  const comprobante = doc.getElementsByTagName('Comprobante')[0];
  const NO_ELEGIBLE = ['GASOLINA', 'SEGURO', 'MEMBRESIA', 'MEMBRESÍA'];
  const traslados = [...doc.getElementsByTagName('Traslado')];
  const ivaTraslado = traslados.find(
    (t) => String(t.getAttribute('Impuesto') || '') === '002'
  );
  return {
    source: 'xml',
    serviceOk: true,
    sucursal: '',
    fecha: isoToDDMMYYYY(comprobante.getAttribute('Fecha')),
    ticketId: comprobante.getAttribute('Folio') || '',
    subtotal: round2(comprobante.getAttribute('SubTotal') || 0),
    iva: round2(ivaTraslado ? ivaTraslado.getAttribute('Importe') || 0 : 0),
    total: round2(comprobante.getAttribute('Total') || 0),
    descuento: round2(comprobante.getAttribute('Descuento') || 0),
    articulosImpresos: conceptos.length,
    items: conceptos.map((c, i) => {
      const descripcion = c.getAttribute('Descripcion') || '';
      const elegible = !NO_ELEGIBLE.some((k) =>
        descripcion.toUpperCase().includes(k)
      );
      return {
        id: `xml-${i}`,
        codigo: c.getAttribute('NoIdentificacion') || '',
        descripcion,
        cantidad: Number(c.getAttribute('Cantidad') || 1),
        precioUnitario: round2(c.getAttribute('ValorUnitario') || 0),
        importe: round2(c.getAttribute('Importe') || 0),
        elegible,
        categoria: null,
        confianza: null,
        revisar: false
      };
    }),
    payloadMetas: null
  };
}

export default function Tickets() {
  const [tickets, setTickets] = useState([]);
  const [mode, setMode] = useState('foto'); // 'foto' | 'xml'
  const [step, setStep] = useState(0); // 0 inactivo, 1 subiendo, 2 leyendo, 3 calculando, 4 listo
  const [status, setStatus] = useState('');
  const [review, setReview] = useState(null); // revisión editable del ticket
  const [summary, setSummary] = useState(null); // acumulado de /tickets/summary
  const [error, setError] = useState(null); // { text, actions: 'foto' | null }
  const [dragging, setDragging] = useState(false);
  const photoInput = useRef(null);
  const cameraInput = useRef(null);
  const xmlInput = useRef(null);
  // Última foto enviada: si el OCR se queda sin tiempo, el botón
  // "Intentar de nuevo" la reenvía sin pedirle al usuario que la
  // vuelva a elegir.
  const lastFileRef = useRef(null);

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
    setReview(null);
    setSummary(null);
    setError(null);
  }

  function isImage(file) {
    return file.type.startsWith('image/');
  }

  function isXml(file) {
    return file.name.toLowerCase().endsWith('.xml') || file.type === 'text/xml';
  }

  // Acumulado de membresía para la tarjeta de impacto de la revisión.
  // Si falla, la revisión usa las metas del payload de /ocr-parse.
  async function loadSummary() {
    try {
      const { data } = await api.get('/tickets/summary');
      setSummary(data);
    } catch {
      setSummary(null);
    }
  }

  async function handleFile(file) {
    if (!file) return;
    lastFileRef.current = file;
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
        const conceptos = doc.getElementsByTagName('Concepto');
        const comprobante = doc.getElementsByTagName('Comprobante')[0];
        if (!comprobante || conceptos.length === 0) {
          throw new Error('xml-invalido');
        }
        setStep(3);
        setStatus('Revisando los datos…');
        await loadSummary();
        setReview(buildReviewFromXml(doc));
        setStep(0);
        setStatus('Revisa los datos antes de guardar.');
      } else {
        setStep(2);
        setStatus('Leyendo tu ticket…');
        const data = await ocrParse(file);
        if (data && data.error === 'timeout') {
          // El backend se rindió a los 60 s (504) o la red se colgó
          // hasta el abort de 90 s: mensaje propio y la foto se
          // conserva en lastFileRef para reintentarlo con la misma.
          setStep(0);
          setStatus('');
          setError({
            text: 'Estamos tardando más de lo normal, intenta de nuevo.',
            actions: 'foto',
            retry: true
          });
          return;
        }
        if (!data || !data.ticket) {
          throw new Error('ocr-sin-respuesta');
        }
        setStep(3);
        setStatus('Calculando tu recompensa…');
        await loadSummary();
        setReview(buildReviewFromOcrParse(data));
        setStep(0);
        setStatus('Revisa los datos antes de guardar.');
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

  // El ticket ya quedó guardado desde la revisión: recargar la lista
  // en segundo plano. La pantalla de revisión sigue montada y muestra
  // su propio panel de éxito con el resumen actualizado; "Agregar otro
  // ticket" vuelve a la captura.
  function handleSaved() {
    load();
  }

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

      {review ? (
        <TicketReview
          review={review}
          summary={summary}
          onRetake={resetState}
          onSaved={handleSaved}
        />
      ) : (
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
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={
                      error.retry
                        ? () => handleFile(lastFileRef.current)
                        : resetState
                    }
                  >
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
        </div>
      )}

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
