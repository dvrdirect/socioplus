const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const { XMLParser } = require('fast-xml-parser');
const Ticket = require('../models/Ticket');
const auth = require('../middleware/auth');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

router.use(auth);

// Artículos no elegibles para la recompensa del 2% (mismas reglas que
// ocr_processor.py y dashboardPayload.js): gasolina, seguros y membresía.
// Solo se usan en el flujo XML, donde el servidor parsea el CFDI y
// asigna la marca él mismo (los conceptos no traen campo `elegible`).
const EXCLUSIONES_ELEGIBLE = ['GASOLINA', 'SEGURO', 'MEMBRESIA', 'MEMBRESÍA'];

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Elegibilidad de un artículo: manda su campo `elegible` (lo marca el
// procesador Python o la revisión manual del usuario). Si no trae el
// campo, es elegible.
function esElegible(item) {
  if (!item) return false;
  if (item.elegible === false) return false;
  return true;
}

// Regla de Daniel (4 dic 2026): el monto elegible NUNCA es la suma de
// los artículos. Es total − IVA − importes de los artículos no elegibles
// (gasolina, seguros, membresía), sin su IVA. El descuento ya está
// reflejado en el total, así que no se resta de nuevo. El resultado
// nunca es negativo.
function calcularEligibleAmount({ total, iva, items }) {
  const noElegibles = (Array.isArray(items) ? items : []).reduce(
    (sum, it) =>
      sum + (esElegible(it) ? 0 : Number(it.amount ?? it.importe ?? 0)),
    0
  );
  return Math.max(
    0,
    round2((Number(total) || 0) - (Number(iva) || 0) - noElegibles)
  );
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
    // IVA trasladado del CFDI (Impuesto 002). Sin él no se puede aplicar
    // la fórmula total − IVA − no elegibles.
    const traslados =
      comp['cfdi:Impuestos']?.['cfdi:Traslados']?.['cfdi:Traslado'] ||
      comp.Impuestos?.Traslados?.Traslado ||
      [];
    const tlist = Array.isArray(traslados) ? traslados : [traslados];
    const ivaTraslado = tlist.find(
      (t) => String(t['@_Impuesto']) === '002'
    );
    data = {
      date: comp['@_Fecha'] || new Date().toISOString(),
      total: Number(comp['@_Total'] || 0),
      subtotal: Number(comp['@_SubTotal'] || 0),
      iva: Number(ivaTraslado?.['@_Importe'] || 0),
      descuento: Number(comp['@_Descuento'] || 0),
      source: 'xml',
      // Los conceptos no traen marca de elegibilidad: el servidor la
      // deduce por palabras clave de la descripción.
      items: list.map((c) => {
        const description = c['@_Descripcion'] || '';
        return {
          description,
          quantity: Number(c['@_Cantidad'] || 1),
          unitPrice: Number(c['@_ValorUnitario'] || 0),
          amount: Number(c['@_Importe'] || 0),
          elegible: !EXCLUSIONES_ELEGIBLE.some((e) =>
            String(description).toUpperCase().includes(e)
          )
        };
      })
    };
  }

  // El servidor recalcula el eligibleAmount SIEMPRE — foto, pdf, xml y
  // manual — y no confía en el valor que mande el cliente: si el cuerpo
  // trae eligibleAmount, se ignora. Fórmula: total − IVA − importes de
  // artículos no elegibles.
  const source = data.source || 'foto';
  const items = Array.isArray(data.items) ? data.items : [];
  const iva = Number(data.iva ?? 0);
  const descuento = Number(data.descuento ?? 0);
  const eligibleAmount = calcularEligibleAmount({
    total: data.total,
    iva,
    items
  });
  // Detección de duplicado (pantalla "Revisa tu ticket"): mismo usuario,
  // mismo ticketId, misma sucursal y misma fecha (día calendario, UTC).
  // Sin ticketId no hay comprobación; force: true la salta. Si la fecha
  // no es válida se salta la comprobación y el guardado falla como antes.
  const ticketId = typeof data.ticketId === 'string' ? data.ticketId.trim() : '';
  const sucursal = typeof data.sucursal === 'string' ? data.sucursal.trim() : '';
  const fechaTicket = data.date ? new Date(data.date) : new Date();
  if (ticketId && data.force !== true
      && !Number.isNaN(fechaTicket.getTime())) {
    const diaInicio = new Date(Date.UTC(
      fechaTicket.getUTCFullYear(), fechaTicket.getUTCMonth(),
      fechaTicket.getUTCDate()));
    const diaFin = new Date(diaInicio.getTime() + 24 * 60 * 60 * 1000);
    const existente = await Ticket.findOne({
      user: req.userId,
      ticketId,
      sucursal: sucursal || null,
      date: { $gte: diaInicio, $lt: diaFin }
    });
    if (existente) {
      return res.status(409).json({
        error: 'DUPLICATE_TICKET',
        message: 'Ya guardaste este ticket.',
        existingTicketId: String(existente._id)
      });
    }
  }
  const ticket = await Ticket.create({
    user: req.userId,
    date: fechaTicket,
    total: Number(data.total || 0),
    subtotal: Number(data.subtotal || 0),
    iva,
    descuento,
    eligibleAmount,
    ticketId: ticketId || undefined,
    sucursal: sucursal || undefined,
    source,
    // Se guarda la marca de elegibilidad normalizada (sin campo = elegible)
    // para que el ticket guardado sea coherente con el cálculo.
    items: items.map((it) => ({
      description: it.description ?? it.descripcion ?? '',
      quantity: Number(it.quantity ?? it.cantidad ?? 1),
      unitPrice: Number(it.unitPrice ?? it.precio_unitario ?? 0),
      amount: Number(it.amount ?? it.importe ?? 0),
      elegible: it.elegible === false ? false : true
    }))
  });
  res.status(201).json(ticket);
});

router.get('/', async (req, res) => {
  const tickets = await Ticket.find({ user: req.userId }).sort({ date: -1 }).limit(100);
  res.json(tickets);
});

// Metas de membresía Ejecutiva (decisión 4 dic 2026): dos metas con
// nombre. El avance se mide sobre el eligibleAmount ya guardado en los
// tickets (compras sin impuestos); el cashback es el 2% con tope anual
// de $10,000. Como el cashback es el 2% de las compras, el progreso por
// compras y por reembolso coinciden.
const TOPE_RECOMPENSA_ANUAL = 10000;
const METAS_MEMBRESIA = [
  {
    nombre: 'cuota de ascenso',
    meta_reembolso: 600,
    requiere_compras_sin_iva: 30000
  },
  {
    nombre: 'membresía completa',
    meta_reembolso: 1200,
    requiere_compras_sin_iva: 60000
  }
];

function construirMetas(eligibleTotal) {
  const acumulado = round2(eligibleTotal);
  const cashback = Math.min(round2(acumulado * 0.02), TOPE_RECOMPENSA_ANUAL);
  return METAS_MEMBRESIA.map((m) => ({
    nombre: m.nombre,
    meta_reembolso: m.meta_reembolso,
    requiere_compras_sin_iva: m.requiere_compras_sin_iva,
    compras_acumuladas: acumulado,
    faltante_compras: round2(
      Math.max(0, m.requiere_compras_sin_iva - acumulado)
    ),
    faltante_reembolso: round2(Math.max(0, m.meta_reembolso - cashback)),
    progreso_porcentaje: round2(
      Math.min(100, (acumulado / m.requiere_compras_sin_iva) * 100)
    )
  }));
}

// Resumen para el panel: gasto elegible y recompensa del 2% (tope $10,000/año).
router.get('/summary', async (req, res) => {
  // OJO: aggregate() NO convierte strings a ObjectId (find() sí lo hace).
  // req.userId viene del JWT como string; sin esta conversión el $match
  // nunca coincidía con el ObjectId guardado y el resumen siempre daba 0.
  const agg = await Ticket.aggregate([
    { $match: { user: new mongoose.Types.ObjectId(req.userId) } },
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
    reward2pct: Math.min(round2(s.eligibleTotal * 0.02), TOPE_RECOMPENSA_ANUAL),
    tope_recompensa_anual: TOPE_RECOMPENSA_ANUAL,
    metas: construirMetas(s.eligibleTotal)
  });
});

module.exports = router;

// Funciones puras exportadas para pruebas locales sin base de datos.
router.calcularEligibleAmount = calcularEligibleAmount;
router.esElegible = esElegible;
router.construirMetas = construirMetas;
