import { useEffect, useState } from 'react';
import Tesseract from 'tesseract.js';
import api from '../services/api.js';

// Vía 1 (la más exacta): XML del CFDI — se lee directo, sin OCR.
// Vía 2: foto o captura del recibo digital — OCR en el navegador con Tesseract.js.
// Vía 3: PDF del ticket — TODO: extraer texto con pdf.js en el navegador.
export default function Tickets() {
  const [tickets, setTickets] = useState([]);
  const [status, setStatus] = useState('');
  const [ocrText, setOcrText] = useState('');

  function load() {
    api.get('/tickets').then(({ data }) => setTickets(data));
  }

  useEffect(load, []);

  async function handleFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    setStatus('Procesando…');

    try {
      if (file.name.toLowerCase().endsWith('.xml')) {
        const text = await file.text();
        const doc = new DOMParser().parseFromString(text, 'text/xml');
        const conceptos = [...doc.getElementsByTagName('Concepto')].map((c) => ({
          description: c.getAttribute('Descripcion') || '',
          quantity: Number(c.getAttribute('Cantidad') || 1),
          unitPrice: Number(c.getAttribute('ValorUnitario') || 0),
          amount: Number(c.getAttribute('Importe') || 0)
        }));
        const comprobante = doc.getElementsByTagName('Comprobante')[0];
        const total = Number(comprobante?.getAttribute('Total') || 0);
        const subtotal = Number(comprobante?.getAttribute('SubTotal') || 0);
        await api.post('/tickets', {
          date: comprobante?.getAttribute('Fecha') || new Date().toISOString(),
          total,
          subtotal,
          eligibleAmount: subtotal,
          items: conceptos,
          source: 'xml'
        });
        setStatus('Ticket XML guardado.');
      } else if (file.type.startsWith('image/')) {
        const { data } = await Tesseract.recognize(file, 'spa');
        setOcrText(data.text);
        setStatus(
          'Texto leído del ticket. Revisa los montos abajo y guárdalo con el total correcto.'
        );
      } else {
        setStatus('Por ahora sube una foto o el XML del CFDI. El PDF llega después.');
        return;
      }
      load();
    } catch {
      setStatus('No se pudo leer el archivo. Intenta con otra foto o el XML.');
    }
  }

  return (
    <div>
      <h1>Mis tickets</h1>
      <div className="card">
        <p>Sube la foto del ticket, la captura del recibo digital o el XML de tu factura.</p>
        <input type="file" accept="image/*,.pdf,.xml" onChange={handleFile} />
        {status && <p>{status}</p>}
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
      {tickets.map((t) => (
        <div className="card" key={t._id}>
          <strong>{new Date(t.date).toLocaleDateString('es-MX')}</strong> — ${t.total} MXN
          <span className="muted"> ({t.source})</span>
        </div>
      ))}
    </div>
  );
}
