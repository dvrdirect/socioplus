const express = require('express');
const multer = require('multer');
const { XMLParser } = require('fast-xml-parser');
const Ticket = require('../models/Ticket');
const auth = require('../middleware/auth');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

router.use(auth);

// Artículos no elegibles para la recompensa del 2% (mismas reglas que
// ocr_processor.py y dashboardPayload.js): gasolina, seguros y membresía.
const EXCLUSIONES_ELEGIBLE = ['GASOLINA', 'SEGURO', 'MEMBRESIA', 'MEMBRESÍA'];

// Elegibilidad de un artículo: respeta la marca que trae el artículo
// (procesador Python o revisión manual); si no trae marca, se deduce
// por palabras clave de la descripción.
function esElegible(item) {
  if (!item) return false;
  if (item.elegible === false) return false;
  if (item.elegible === true) return true;
  const descripcion = String(item.description || item.descripcion || '').toUpperCase();
  return !EXCLUSIONES_ELEGIBLE.some((e) => descripcion.includes(e));
}

// Crear ticket. El OCR corre en el navegador; el frontend manda los datos ya
// extraídos. Si el archivo es el XML del CFDI, se parsea aquí en el servidor.
router.post('/', upload.single('file'), async (req, res) => {
  let data = req.body;

  if (req.file && req.file.originalname.toLowerCase().endsWith('.xml')) {
    const parser = new XMLParser({ ignoreAttributes: false });
    const cfdi = parser.parse(req.file.buffer.toString('utf8'));
    const comp = cfdi['cfdi:Comprobante'] || cfdi.Comprobante || {};
    const conceptos =
      comp['cfdi:Conceptos']?.['cfdi:Concepto'] || comp.Conceptos?.Concepto || [];
    const list = Array.isArray(conceptos) ? conceptos : [conceptos];
    data = {
      date: comp['@_Fecha'] || new Date().toISOString(),
      total: Number(comp['@_Total'] || 0),
      subtotal: Number(comp['@_SubTotal'] || 0),
      eligibleAmount: Number(comp['@_SubTotal'] || 0),
      source: 'xml',
      items: list.map((c) => ({
        description: c['@_Descripcion'] || '',
        quantity: Number(c['@_Cantidad'] || 1),
        unitPrice: Number(c['@_ValorUnitario'] || 0),
        amount: Number(c['@_Importe'] || 0)
      }))
    };
  }

  // Reglas de elegibilidad: en tickets de foto o PDF el servidor impone
  // el eligibleAmount — suma solo los artículos elegibles (sin IVA) — y
  // no confía en el valor que mande el cliente. La vía XML no se toca:
  // el CFDI trae los importes exactos y el eligibleAmount = subtotal.
  const source = data.source || 'foto';
  if (source === 'foto' || source === 'pdf') {
    const items = Array.isArray(data.items) ? data.items : [];
    data.eligibleAmount =
      Math.round(
        items.reduce(
          (sum, it) =>
            sum + (esElegible(it) ? Number(it.amount ?? it.importe ?? 0) : 0),
          0
        ) * 100
      ) / 100;
  }
  const ticket = await Ticket.create({
    user: req.userId,
    date: data.date || new Date(),
    total: Number(data.total || 0),
    subtotal: Number(data.subtotal || 0),
    eligibleAmount: Number(data.eligibleAmount ?? data.subtotal ?? 0),
    source,
    items: data.items || []
  });
  res.status(201).json(ticket);
});

router.get('/', async (req, res) => {
  const tickets = await Ticket.find({ user: req.userId }).sort({ date: -1 }).limit(100);
  res.json(tickets);
});

// Resumen para el panel: gasto elegible y recompensa del 2% (tope $10,000/año).
router.get('/summary', async (req, res) => {
  const agg = await Ticket.aggregate([
    { $match: { user: req.userId } },
    {
      $group: {
        _id: null,
        totalSpent: { $sum: '$total' },
        eligibleTotal: { $sum: '$eligibleAmount' },
        ticketCount: { $sum: 1 }
      }
    }
  ]);
  const s = agg[0] || { totalSpent: 0, eligibleTotal: 0, ticketCount: 0 };
  res.json({
    totalSpent: s.totalSpent,
    eligibleTotal: s.eligibleTotal,
    ticketCount: s.ticketCount,
    reward2pct: Math.min(s.eligibleTotal * 0.02, 10000)
  });
});

module.exports = router;
