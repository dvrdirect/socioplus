import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Tesseract from 'tesseract.js';
import api from '../services/api.js';
import Notice from '../components/Notice.jsx';

const DEMO_ENABLED = import.meta.env.VITE_DEMO_MODE === 'true';

// Vía 1 (la más exacta): XML del CFDI — se lee directo, sin OCR.
// Vía 2: foto o captura del recibo digital — OCR en el navegador con Tesseract.js.
// Vía 3: PDF del ticket — TODO: extraer texto con pdf.js en el navegador.
export default function Tickets() {
  const [tickets, setTickets] = useState([]);
  const [mode, setMode] = useState('foto'); // 'foto' | 'xml'
  const [step, setStep] = useState(0); // 0 inactivo, 1 subiendo, 2 leyendo, 3 calculando, 4 listo
  const [status, setStatus] = useState('');
  const [ocrText, setOcrText] = useState('');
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
        setStep(0);
        setStatus('Texto leído del ticket. Revisa los montos abajo y guárdalo con el total correcto.');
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

        {ocrText && (
          <div>
            <h3>Texto detectado (revísalo antes de guardar)</h3>
            <pre style={{ whiteSpace: 'pre-wrap' }}>{ocrText}</pre>
            <p className="muted">
              TODO: extraer total y fecha del texto y guardar el ticket desde aquí.
            </p>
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
