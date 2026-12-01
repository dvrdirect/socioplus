const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const speakeasy = require('speakeasy');
const passport = require('passport');
const User = require('../models/User');
const auth = require('../middleware/auth');

const router = express.Router();

function signToken(user) {
  return jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

function socialCallback(req, res) {
  const token = signToken(req.user);
  res.redirect(`${process.env.FRONTEND_URL}/auth/callback?token=${token}`);
}

// --- Correo + contraseña (última opción) ---
router.post('/register', async (req, res) => {
  const { email, password, displayName } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Faltan datos' });
  if (await User.findOne({ email })) {
    return res.status(400).json({ error: 'Ese correo ya tiene cuenta' });
  }
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({ email, passwordHash, displayName });
  res.status(201).json({ token: signToken(user) });
});

router.post('/login', async (req, res) => {
  const { email, password, mfaToken } = req.body;
  const user = await User.findOne({ email });
  if (!user || !user.passwordHash) {
    return res.status(401).json({ error: 'Correo o contraseña incorrectos' });
  }
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: 'Correo o contraseña incorrectos' });
  if (user.mfaEnabled) {
    if (!mfaToken) return res.json({ mfaRequired: true });
    const valid = speakeasy.totp.verify({
      secret: user.mfaSecret,
      encoding: 'base32',
      token: mfaToken,
      window: 1
    });
    if (!valid) return res.status(401).json({ error: 'Código MFA incorrecto' });
  }
  res.json({ token: signToken(user) });
});

// --- MFA (TOTP, app de autenticación) ---
router.post('/mfa/setup', auth, async (req, res) => {
  const secret = speakeasy.generateSecret({ name: 'SocioPlus' });
  await User.findByIdAndUpdate(req.userId, { mfaSecret: secret.base32 });
  res.json({ otpauthUrl: secret.otpauth_url });
});

router.post('/mfa/verify', auth, async (req, res) => {
  const { token } = req.body;
  const user = await User.findById(req.userId);
  const valid = speakeasy.totp.verify({
    secret: user.mfaSecret,
    encoding: 'base32',
    token,
    window: 1
  });
  if (!valid) return res.status(401).json({ error: 'Código incorrecto' });
  user.mfaEnabled = true;
  await user.save();
  res.json({ ok: true });
});

// --- Google ---
router.get('/google', passport.authenticate('google', { scope: ['profile', 'email'] }));
router.get(
  '/google/callback',
  passport.authenticate('google', { session: false }),
  socialCallback
);

// --- Facebook ---
router.get('/facebook', passport.authenticate('facebook', { scope: ['email'] }));
router.get(
  '/facebook/callback',
  passport.authenticate('facebook', { session: false }),
  socialCallback
);

module.exports = router;
