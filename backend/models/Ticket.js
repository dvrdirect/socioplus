const mongoose = require('mongoose');

const itemSchema = new mongoose.Schema(
  {
    description: { type: String },
    quantity: { type: Number, default: 1 },
    unitPrice: { type: Number, default: 0 },
    amount: { type: Number, default: 0 },
    // Lo marca el procesador Python (ocr_processor.py) o la revisión
    // manual del usuario. Si no viene, el servidor lo deduce por reglas.
    elegible: { type: Boolean },
    // El OCR marcó este renglón como dudoso (revisar=true) y, si la
    // hubo, la sugerencia de importe que propuso sin aplicar.
    // Se guarda tal cual para que el backend recalcule `provisional`
    // aunque el cliente mienta sobre el flag.
    revisar: { type: Boolean },
    sugerenciaImporte: { type: Number }
  },
  { _id: false }
);

// Corrección que el OCR aplicó a un total del encabezado (C5): el valor
// leído, el valor reparado y el motivo. `aceptada` la marca el usuario
// en la pantalla de revisión; mientras no se acepte, la corrección
// mantiene el ticket como provisional.
const correccionSchema = new mongoose.Schema(
  {
    campo: { type: String },
    leido: { type: Number },
    valor: { type: Number },
    motivo: { type: String },
    aceptada: { type: Boolean, default: false }
  },
  { _id: false }
);

// Validación cruzada del encabezado tal como la reportó el OCR.
const validacionCruzadaSchema = new mongoose.Schema(
  {
    ok: { type: Boolean },
    diferencia: { type: Number },
    testigosTotal: [{ type: Number }],
    problemas: [{ type: String }]
  },
  { _id: false }
);

const ticketSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    date: { type: Date, required: true },
    store: { type: String, default: 'Costco' },
    // Folio impreso del ticket y sucursal: sirven para detectar
    // duplicados (mismo ticketId + sucursal + fecha) en POST /api/tickets.
    ticketId: { type: String, trim: true },
    sucursal: { type: String, trim: true },
    total: { type: Number, required: true },
    // Subtotal antes de impuestos (base del cálculo de recuperación).
    subtotal: { type: Number, default: 0 },
    // IVA del ticket (el total ya lo incluye). Se guarda para aplicar la
    // regla eligibleAmount = total − IVA − importes no elegibles.
    iva: { type: Number, default: 0 },
    // Descuento total del ticket. Ya está reflejado en el total, así que
    // no se resta de nuevo en el cálculo de elegibilidad.
    descuento: { type: Number, default: 0 },
    // Compras elegibles antes de impuestos: total − IVA − importes de
    // artículos no elegibles (gasolina, seguros, membresía). NUNCA la
    // suma de los artículos.
    eligibleAmount: { type: Number, default: 0 },
    // Estado de cuadre tal como lo reportó el OCR ("cuadra" |
    // "revisar_lectura" | "ticket_no_cuadra_solo"). Sin él (XML,
    // manual o clientes viejos) el backend lo deriva de la diferencia
    // entre artículos y subtotal. `cuadra` sigue siendo booleano y no
    // se guarda: se deriva de estadoCuadre/diferencia al leer.
    estadoCuadre: {
      type: String,
      enum: ['cuadra', 'revisar_lectura', 'ticket_no_cuadra_solo'],
      default: null
    },
    // Diferencia artículos − subtotal en pesos, tal como quedó al
    // guardar (la del OCR es neta de cupones; sin ella se calcula
    // desde los artículos guardados).
    diferencia: { type: Number, default: 0 },
    // Correcciones del OCR al encabezado, con su aceptación.
    correcciones: [correccionSchema],
    // Validación cruzada del encabezado tal como la reportó el OCR.
    validacionCruzada: validacionCruzadaSchema,
    // El cashback de este ticket NO es definitivo: su base elegible no
    // se suma a los acumulados de membresía hasta que el usuario lo
    // confirme. Lo decide el backend al guardar (ver calcularProvisional
    // en routes/tickets.js); nunca se confía en el flag que manda el
    // cliente. Los tickets viejos (sin campo) cuentan como definitivos.
    provisional: { type: Boolean, default: false },
    // Marca de revisión manual: ticket que no cuadra por sí mismo con
    // |diferencia| mayor que el umbral (UMBRAL_REVISION_MANUAL_PESOS).
    revisionManual: { type: Boolean, default: false },
    currency: { type: String, default: 'MXN' },
    country: { type: String, default: 'MX' },
    source: { type: String, enum: ['foto', 'pdf', 'xml', 'manual'], default: 'foto' },
    items: [itemSchema]
  },
  { timestamps: true }
);

ticketSchema.index({ user: 1, date: -1 });
ticketSchema.index({ user: 1, ticketId: 1, sucursal: 1, date: 1 });

module.exports = mongoose.model('Ticket', ticketSchema);
