const { findUserById } = require("../models/userModel");
const { isEmailVerificationRequired } = require("../utils/emailVerification");

async function attachUser(req, res, next) {
  res.locals.user = null;

  if (!req.session.userId) {
    return next();
  }

  try {
    const user = await findUserById(req.session.userId);

    if (!user) {
      req.session.destroy(() => {});
      return next();
    }

    req.user = user;
    res.locals.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

function requireUser(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      message: "Nejdriv se prihlas."
    });
  }

  return next();
}

function requireVerifiedUser(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      message: "Nejdriv se prihlas."
    });
  }

  if (isEmailVerificationRequired() && !req.user.email_verified_at) {
    return res.status(403).json({
      message: "Nejdřív ověř svůj e-mail zadáním kódu z registrace.",
      requiresEmailVerification: true
    });
  }

  return next();
}

function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      message: "Nejdriv se prihlas."
    });
  }

  if (!req.user.is_admin) {
    return res.status(403).json({
      message: "Tato sekce je jen pro administrátora."
    });
  }

  return next();
}

module.exports = {
  attachUser,
  requireAdmin,
  requireUser,
  requireVerifiedUser
};
