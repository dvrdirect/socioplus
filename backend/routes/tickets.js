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

// Umbral de revisión manual para tickets que no cuadran por sí mismos
// (decisión de Daniel, dic 2026): mientras |diferencia| supere este
// valor en pesos, el ticket se guarda provisional y con marca de
// revisión manual. Configurable con la variable de entorno
// UMBRAL_REVISION_MANUAL_PESOS; por omisión $1.00.
const UMBRAL_REVISION_MANUAL_PESOS = Number(
  process.env.UMBRAL_REVISION_MANUAL_PESOS ?? '1'
);

// Decide si el ticket se guarda como PROVISIONAL y si necesita revisión
// manual. Es la defensa del backend: se recalcula SIEMPRE desde los
// datos que llegan (estado del OCR, correcciones, validación cruzada y
// artículos) y NUNCA se confía en el flag `provisional` que mande el
// cliente o el OCR. Misma semántica que el parser Python (C5b/PASO 2):
// - estado_cuadre distinto de "cuadra" -> provisional. Para
//   "ticket_no_cuadra_solo" manda el umbral: con |diferencia| <=
//   UMBRAL_REVISION_MANUAL_PESOS la diferencia se considera ruido y el
//   ticket puede ser definitivo; por encima, provisional + revisión
//   manual. ("revisar_lectura" siempre es provisional: la lectura
//   puede estar mal y solo la revisión del usuario la confirma.)
// - correcciones sin confirmar (aceptada !== true) -> provisional.
// - validacion_cruzada.ok === false -> provisional.
// - un artículo NO elegible con revisar=true -> provisional. La base
//   es total − IVA − Σ no elegibles, así que solo los no elegibles
//   dudosos la mueven; un artículo elegible con revisar=true no
//   cambia el número (T3: AGUACATE HASS con confianza 0.8381 y
//   revisar=true, pero el ticket cuadra) y NO hace provisional al
//   ticket. Por eso la regla del encargo ("algún artículo tenga
//   revisar=true") se aplica solo a los no elegibles: aplicarla a
//   todos haría provisional a T3, el único caso definitivo.
// - sin estado_cuadre (XML, manual o clientes viejos) se deriva de la
//   diferencia artículos − subtotal: si no cuadra, provisional como
//   "revisar_lectura".
// Devuelve { provisional, revisionManual, motivos }.
function calcularProvisional({
  estadoCuadre,
  diferencia,
  correcciones,
  validacionCruzada,
  items,
  subtotal
}) {
  const motivos = [];
  let revisionManual = false;
  const lista = Array.isArray(items) ? items : [];
  const pendientes = (Array.isArray(correcciones) ? correcciones : []).filter(
    (c) => c.aceptada !== true
  );
  const diferenciaNum =
    diferencia != null
      ? Number(diferencia) || 0
      : round2(
          lista.reduce((s, it) => s + (Number(it.amount ?? it.importe ?? 0) || 0), 0) -
            (Number(subtotal) || 0)
        );

  if (estadoCuadre === 'revisar_lectura') {
    motivos.push('estado_cuadre');
  } else if (estadoCuadre === 'ticket_no_cuadra_solo') {
    if (Math.abs(diferenciaNum) > UMBRAL_REVISION_MANUAL_PESOS) {
      motivos.push('no_cuadra_solo');
      revisionManual = true;
    }
  } else if (!estadoCuadre) {
    // Sin estado del OCR: el cuadre se deriva de lo guardado.
    if (Math.abs(diferenciaNum) > 0.01) motivos.push('diferencia');
  }
  if (pendientes.length > 0) motivos.push('correcciones');
  if (validacionCruzada && validacionCruzada.ok === false) {
    motivos.push('validacion_cruzada');
  }
  if (
    lista.some((it) => it.revisar === true && it.elegible === false)
  ) {
    motivos.push('articulo_no_elegible_en_revision');
  }
  return {
    provisional: motivos.length > 0,
    revisionManual,
    motivos
  };
}

// Consulta de duplicado (pantalla "Revisa tu ticket"): mismo usuario,
// mismo ticketId, misma sucursal y misma fecha (día calendario, UTC).
// Sin ticketId o con fecha inválida no hay comprobación (null). Pura
// para poder probarla sin base de datos.
function consultaDuplicado({ userId, ticketId, sucursal, date }) {
  const id = typeof ticketId === 'string' ? ticketId.trim() : '';
  const fecha = date ? new Date(date) : new Date();
  if (!id || Number.isNaN(fecha.getTime())) return null;
  const diaInicio = new Date(
    Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate())
  );
  const diaFin = new Date(diaInicio.getTime() + 24 * 60 * 60 * 1000);
  return {
    query: {
      user: userId,
      ticketId: id,
      sucursal: (typeof sucursal === 'string' ? sucursal.trim() : '') || null,
      date: { $gte: diaInicio, $lt: diaFin }
    },
    diaInicio,
    diaFin
  };
}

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
  // Los campos nuevos del OCR se pasan tal cual; el backend los
  // normaliza y NUNCA confía en el `provisional` que mande el cliente:
  // se recalcula abajo con calcularProvisional.
  const estadosCuadre = ['cuadra', 'revisar_lectura', 'ticket_no_cuadra_solo'];
  const estadoCuadre = estadosCuadre.includes(data.estadoCuadre)
    ? data.estadoCuadre
    : null;
  const correcciones = (Array.isArray(data.correcciones) ? data.correcciones : []).map(
    (c) => ({
      campo: String(c.campo ?? ''),
      leido: Number(c.leido ?? c.valorAnterior ?? 0) || 0,
      valor: Number(c.valor ?? c.valorNuevo ?? 0) || 0,
      motivo: String(c.motivo ?? ''),
      aceptada: c.aceptada === true
    })
  );
  const validacionCruzada =
    data.validacionCruzada && typeof data.validacionCruzada === 'object'
      ? {
          ok: data.validacionCruzada.ok === true,
          diferencia:
            data.validacionCruzada.diferencia != null
              ? Number(data.validacionCruzada.diferencia) || 0
              : undefined,
          testigosTotal: Array.isArray(data.validacionCruzada.testigosTotal)
            ? data.validacionCruzada.testigosTotal.map((n) => Number(n) || 0)
            : undefined,
          problemas: Array.isArray(data.validacionCruzada.problemas)
            ? data.validacionCruzada.problemas.map((p) => String(p))
            : undefined
        }
      : undefined;
  const itemsNormalizados = items.map((it) => ({
    description: it.description ?? it.descripcion ?? '',
    quantity: Number(it.quantity ?? it.cantidad ?? 1),
    unitPrice: Number(it.unitPrice ?? it.precio_unitario ?? 0),
    amount: Number(it.amount ?? it.importe ?? 0),
    elegible: it.elegible === false ? false : true,
    revisar: it.revisar === true,
    sugerenciaImporte:
      it.sugerenciaImporte != null ? Number(it.sugerenciaImporte) || 0 : undefined
  }));
  // Diferencia artículos − subtotal. La del OCR es neta de cupones y el
  // backend no recibe la lista de cupones, así que no puede
  // recalcularla: se toma la neta que manda el cliente cuando viene
  // (`diferenciaOcr`); si no, la viva (artículos − subtotal) y, si
  // tampoco viene, se deriva de los artículos guardados.
  const diferencia =
    data.diferenciaOcr != null
      ? Number(data.diferenciaOcr) || 0
      : data.diferencia != null
        ? Number(data.diferencia) || 0
        : round2(
            itemsNormalizados.reduce((s, it) => s + (Number(it.amount) || 0), 0) -
              (Number(data.subtotal) || 0)
          );
  // Regla de cashback (decisión de Daniel, dic 2026): se decide AQUÍ,
  // en el backend, nunca en el frontend. Provisional = no se suma a
  // los acumulados definitivos hasta que el usuario confirme.
  const { provisional, revisionManual } = calcularProvisional({
    estadoCuadre,
    diferencia,
    correcciones,
    validacionCruzada,
    items: itemsNormalizados,
    subtotal: data.subtotal
  });
  // Detección de duplicado (pantalla "Revisa tu ticket"): mismo usuario,
  // mismo ticketId, misma sucursal y misma fecha (día calendario, UTC).
  // Sin ticketId no hay comprobación; force: true la salta. Si la fecha
  // no es válida se salta la comprobación y el guardado falla como antes.
  const ticketId = typeof data.ticketId === 'string' ? data.ticketId.trim() : '';
  const sucursal = typeof data.sucursal === 'string' ? data.sucursal.trim() : '';
  const fechaTicket = data.date ? new Date(data.date) : new Date();
  const dup = data.force !== true
    ? consultaDuplicado({
        userId: req.userId,
        ticketId,
        sucursal,
        date: fechaTicket
      })
    : null;
  if (dup) {
    const existente = await Ticket.findOne(dup.query);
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
    estadoCuadre,
    diferencia,
    correcciones,
    validacionCruzada,
    provisional,
    revisionManual,
    ticketId: ticketId || undefined,
    sucursal: sucursal || undefined,
    source,
    // Se guarda la marca de elegibilidad normalizada (sin campo = elegible)
    // para que el ticket guardado sea coherente con el cálculo.
    items: itemsNormalizados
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
// Solo cuentan los tickets DEFINITIVOS: los provisionales no se suman
// a los acumulados (su base se reporta aparte en
// provisionalEligibleTotal, con su conteo). Los tickets viejos, sin
// campo `provisional`, cuentan como definitivos.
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
        eligibleTotal: {
          $sum: {
            $cond: [{ $ne: ['$provisional', true] }, '$eligibleAmount', 0]
          }
        },
        provisionalEligibleTotal: {
          $sum: { $cond: ['$provisional', '$eligibleAmount', 0] }
        },
        ticketCount: { $sum: 1 },
        provisionalCount: { $sum: { $cond: ['$provisional', 1, 0] } }
      }
    }
  ]);
  const s = agg[0] || {
    totalSpent: 0,
    eligibleTotal: 0,
    provisionalEligibleTotal: 0,
    ticketCount: 0,
    provisionalCount: 0
  };
  res.json({
    totalSpent: round2(s.totalSpent),
    eligibleTotal: round2(s.eligibleTotal),
    provisionalEligibleTotal: round2(s.provisionalEligibleTotal || 0),
    ticketCount: s.ticketCount,
    provisionalCount: s.provisionalCount || 0,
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
router.calcularProvisional = calcularProvisional;
router.consultaDuplicado = consultaDuplicado;
router.UMBRAL_REVISION_MANUAL_PESOS = UMBRAL_REVISION_MANUAL_PESOS;
