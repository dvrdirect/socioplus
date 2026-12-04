require('dotenv').config();
const express = require('express');
const cors = require('cors');
const passport = require('passport');
const connectDB = require('./config/db');
require('./config/passport');

const app = express();
// Orígenes permitidos (sin "*" en producción): el frontend desplegado
// (FRONTEND_URL, p. ej. http://34.56.126.3 en la VM) y el desarrollo
// local en Vite (5173 dev, 4173 preview). El navegador bloquea
// cualquier otro origen.
const allowedOrigins = [
  process.env.FRONTEND_URL,
  'http://localhost:5173',
  'http://localhost:4173'
].filter(Boolean);
app.use(cors({ origin: allowedOrigins }));
app.use(express.json());
app.use(passport.initialize());

connectDB();

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/tickets', require('./routes/tickets'));

// TODO: webhooks de Stripe / Mercado Pago para activar y renovar suscripciones.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`API escuchando en puerto ${PORT}`));
