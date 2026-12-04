const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const FacebookStrategy = require('passport-facebook').Strategy;
const User = require('../models/User');

async function findOrCreate(provider, profile) {
  const query = { [`${provider}Id`]: profile.id };
  let user = await User.findOne(query);
  if (user) return user;
  if (profile.emails && profile.emails[0]) {
    user = await User.findOne({ email: profile.emails[0].value });
    if (user) {
      user[`${provider}Id`] = profile.id;
      await user.save();
      return user;
    }
  }
  return User.create({
    [`${provider}Id`]: profile.id,
    email: profile.emails && profile.emails[0] ? profile.emails[0].value : undefined,
    displayName: profile.displayName
  });
}

// Auth social DESACTIVADO por ahora (decisión 4 dic 2026): Google y
// Facebook necesitan HTTPS en la URL de regreso, y la VM todavía es
// HTTP sin dominio. Las estrategias solo se registran cuando sus
// credenciales existen; sin ellas el servidor arranca igual y solo
// funciona el registro/inicio de sesión con correo y contraseña.
// Para reactivarlas: poner GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET
// (y FACEBOOK_APP_ID/FACEBOOK_APP_SECRET) en el .env y reiniciar.
if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: '/api/auth/google/callback'
      },
      (accessToken, refreshToken, profile, done) => {
        findOrCreate('google', profile).then((u) => done(null, u)).catch(done);
      }
    )
  );
} else {
  console.warn('Auth social: Google desactivado (faltan GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET).');
}

if (process.env.FACEBOOK_APP_ID && process.env.FACEBOOK_APP_SECRET) {
  passport.use(
    new FacebookStrategy(
      {
        clientID: process.env.FACEBOOK_APP_ID,
        clientSecret: process.env.FACEBOOK_APP_SECRET,
        callbackURL: '/api/auth/facebook/callback',
        profileFields: ['id', 'displayName', 'emails']
      },
      (accessToken, refreshToken, profile, done) => {
        findOrCreate('facebook', profile).then((u) => done(null, u)).catch(done);
      }
    )
  );
} else {
  console.warn('Auth social: Facebook desactivado (faltan FACEBOOK_APP_ID/FACEBOOK_APP_SECRET).');
}
