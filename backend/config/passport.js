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
