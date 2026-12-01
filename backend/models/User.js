const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    email: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
    // Solo para registro por correo. Nunca se guarda en texto plano.
    passwordHash: { type: String },
    googleId: { type: String, sparse: true, unique: true },
    facebookId: { type: String, sparse: true, unique: true },
    displayName: { type: String },
    membershipType: { type: String, enum: ['Dorada', 'Executive'], default: 'Dorada' },
    // Planes SocioPlus (informe 1 dic 2026, sección 4): free, 199, 299, 399 (Negocio).
    plan: { type: String, enum: ['free', '199', '299', '399'], default: 'free' },
    planExpiresAt: { type: Date },
    mfaEnabled: { type: Boolean, default: false },
    mfaSecret: { type: String }
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
