const mongoose = require('mongoose');

const itemSchema = new mongoose.Schema(
  {
    description: { type: String },
    quantity: { type: Number, default: 1 },
    unitPrice: { type: Number, default: 0 },
    amount: { type: Number, default: 0 },
    // Lo marca el procesador Python (ocr_processor.py) o la revisión
    // manual del usuario. Si no viene, el servidor lo deduce por reglas.
    elegible: { type: Boolean }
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
