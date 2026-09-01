const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const passport = require("passport");
const GoogleStrategy = require("passport-google-oidc");
const {
  createGoogleUser,
  createPasswordResetToken,
  createUser,
  deleteSessionsForUser,
  createEmailVerificationCode,
  createPhoneVerificationCode,
  consumePasswordResetToken,
  disableUserTwoFactor,
  enableUserTwoFactor,
  findActivePasswordResetTokenByHash,
  findLatestPhoneVerificationCode,
  findProviderProfileByUserId,
  findProviderProfileByUserIdForOwner,
  findUserByEmail,
  findUserByGoogleSub,
  findUserById,
  findLatestEmailVerificationCode,
  findLatestPasswordResetToken,
  listProviderProfiles,
  invalidateActiveEmailVerificationCodes,
  invalidateActivePasswordResetTokens,
  invalidateActivePhoneVerificationCodes,
  linkGoogleIdentityToUser,
  markPasswordResetTwoFactorVerified,
  markUserPhoneVerified,
  markUserEmailVerified,
  consumePhoneVerificationCode,
  consumeEmailVerificationCode,
  upsertProviderProfile
} = require("../models/userModel");
const { requireUser, requireVerifiedUser } = require("../middleware/auth");
const { createAdminAuditLog } = require("../models/adminAuditModel");
const { createRateLimitMiddleware } = require("../middleware/rateLimit");
const {
  isValidEmail,
  isValidImageDataUrl,
  isValidPhone,
  normalizePhone,
  validatePassword
} = require("../utils/validation");
const { pool } = require("../db");
const { saveProfilePhotoFromDataUrl } = require("../utils/uploads");
const { sendMail } = require("../utils/mail");
const { isEmailVerificationRequired } = require("../utils/emailVerification");
const { geocodeCityCoordinates } = require("../utils/geocoding");
const {
  buildTwoFactorOtpAuthUrl,
  createTwoFactorQrCodeDataUrl,
  generateTwoFactorSecret,
  verifyTwoFactorToken
} = require("../utils/totp");

const router = express.Router();
const allowedRoles = ["poptavajici", "nabizejici"];
const verificationCodeTtlMinutes = 5;
const resendCooldownSeconds = 60;
const phoneVerificationCodeTtlMinutes = 10;
const passwordResetTokenTtlMinutes = Math.max(5, Number(process.env.PASSWORD_RESET_TTL_MINUTES || 30));
const twoFactorSetupSessionKey = "pendingTwoFactorSetupSecret";
const twoFactorLoginSessionKey = "pendingTwoFactorUserId";
const googleAuthSessionKey = "pendingGoogleAuthNext";
const twoFactorTrustCookieName = process.env.TWO_FACTOR_TRUST_COOKIE_NAME || "marketplace.2fa_trust";
const twoFactorTrustTtlMs = 1000 * 60 * 60 * 24 * 30;
const authWriteRateLimit = createRateLimitMiddleware({
  keyPrefix: "auth-write",
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  message: "Zkoušíš to moc často. Zkus přihlášení nebo registraci znovu za chvíli."
});

function hashVerificationCode(code) {
  return crypto.createHash("sha256").update(String(code)).digest("hex");
}

function hashPasswordResetToken(token) {
  return crypto.createHash("sha256").update(`password-reset:${String(token || "")}`).digest("hex");
}

function isProductionEnvironment() {
  return process.env.NODE_ENV === "production";
}

function getTwoFactorTrustSigningSecret() {
  return process.env.TWO_FACTOR_TRUST_SECRET || process.env.SESSION_SECRET || "development-secret";
}

function getTwoFactorTrustCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: isProductionEnvironment(),
    maxAge: twoFactorTrustTtlMs,
    path: "/"
  };
}

function readCookieValue(req, cookieName) {
  const rawHeader = String(req.headers.cookie || "");

  if (!rawHeader) {
    return "";
  }

  const cookies = rawHeader.split(";").map((item) => item.trim()).filter(Boolean);
  const match = cookies.find((item) => item.startsWith(`${cookieName}=`));

  if (!match) {
    return "";
  }

  return decodeURIComponent(match.slice(cookieName.length + 1));
}

// Session fixation: při každé změně úrovně oprávnění musí session dostat nové ID.
// Bez toho zůstane cookie, kterou útočník oběti podstrčil, po přihlášení platná.
function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    if (typeof req.session?.regenerate !== "function") {
      return resolve();
    }

    req.session.regenerate((error) => (error ? reject(error) : resolve()));
  });
}

async function startAuthenticatedSession(req, userId) {
  await regenerateSession(req);
  req.session.userId = userId;
}

async function startPendingTwoFactorSession(req, userId) {
  await regenerateSession(req);
  req.session[twoFactorLoginSessionKey] = userId;
}

function buildTwoFactorTrustVersion(user) {
  // password_changed_at je součástí verze schválně: po resetu hesla se všechny
  // dřív vydané trust cookies samy zneplatní.
  const passwordChangedAt = user?.password_changed_at
    ? new Date(user.password_changed_at).getTime()
    : "";

  return crypto
    .createHash("sha256")
    .update(`${user?.id || ""}:${user?.two_factor_secret || ""}:${user?.two_factor_enabled_at || ""}:${passwordChangedAt}`)
    .digest("hex")
    .slice(0, 24);
}

function signTwoFactorTrustPayload(serializedPayload) {
  return crypto
    .createHmac("sha256", getTwoFactorTrustSigningSecret())
    .update(String(serializedPayload || ""))
    .digest("hex");
}

function createTwoFactorTrustToken(user) {
  const payload = {
    uid: Number(user.id),
    exp: Date.now() + twoFactorTrustTtlMs,
    ver: buildTwoFactorTrustVersion(user)
  };
  const serializedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = signTwoFactorTrustPayload(serializedPayload);
  return `${serializedPayload}.${signature}`;
}

function verifyTwoFactorTrustToken(user, token) {
  const rawToken = String(token || "").trim();

  if (!rawToken || !user?.two_factor_enabled || !user?.two_factor_secret) {
    return false;
  }

  const [serializedPayload, providedSignature] = rawToken.split(".");

  if (!serializedPayload || !providedSignature) {
    return false;
  }

  const expectedSignature = signTwoFactorTrustPayload(serializedPayload);

  if (providedSignature.length !== expectedSignature.length) {
    return false;
  }

  if (!crypto.timingSafeEqual(Buffer.from(providedSignature), Buffer.from(expectedSignature))) {
    return false;
  }

  try {
    const payload = JSON.parse(Buffer.from(serializedPayload, "base64url").toString("utf8"));

    if (Number(payload?.uid) !== Number(user.id)) {
      return false;
    }

    if (!Number.isFinite(Number(payload?.exp)) || Number(payload.exp) <= Date.now()) {
      return false;
    }

    if (String(payload?.ver || "") !== buildTwoFactorTrustVersion(user)) {
      return false;
    }

    return true;
  } catch (error) {
    return false;
  }
}

function setTwoFactorTrustCookie(res, user) {
  res.cookie(
    twoFactorTrustCookieName,
    createTwoFactorTrustToken(user),
    getTwoFactorTrustCookieOptions()
  );
}

function clearTwoFactorTrustCookie(res) {
  res.clearCookie(twoFactorTrustCookieName, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProductionEnvironment(),
    path: "/"
  });
}

function generateVerificationCode() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, "0");
}

function getAppUrl() {
  return process.env.APP_URL || "http://localhost:3000";
}

function normalizeNextPath(value) {
  const fallback = "/profil";
  const raw = String(value || "").trim();

  if (!raw.startsWith("/") || raw.startsWith("//")) {
    return fallback;
  }

  return raw;
}

function getGoogleOAuthConfig() {
  const clientId = String(process.env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = String(process.env.GOOGLE_CLIENT_SECRET || "").trim();
  const redirectUri = String(process.env.GOOGLE_REDIRECT_URI || `${getAppUrl()}/api/auth/google/callback`).trim();
  const authUrl = String(process.env.GOOGLE_AUTH_URL || "https://accounts.google.com/o/oauth2/v2/auth").trim();
  const tokenUrl = String(process.env.GOOGLE_TOKEN_URL || "https://oauth2.googleapis.com/token").trim();
  const userInfoUrl = String(process.env.GOOGLE_USERINFO_URL || "https://openidconnect.googleapis.com/v1/userinfo").trim();

  return {
    clientId,
    clientSecret,
    redirectUri,
    authUrl,
    tokenUrl,
    userInfoUrl,
    enabled: Boolean(clientId && clientSecret && redirectUri)
  };
}

function buildGoogleAuthRedirectUrl(req, status, details = {}) {
  const params = new URLSearchParams();
  params.set("googleAuth", status);

  if (details.next) {
    params.set("next", details.next);
  }

  if (details.message) {
    params.set("message", details.message);
  }

  if (details.step) {
    params.set("authStep", details.step);
  }

  return `/login?${params.toString()}`;
}

async function resolveGoogleUser(profile) {
  const googleSub = String(profile?.id || profile?.sub || "").trim();
  const normalizedEmail = String(
    profile?.emails?.[0]?.value
    || profile?.email
    || ""
  ).trim().toLowerCase();
  const displayName = String(
    profile?.displayName
    || profile?.name?.givenName
    || profile?.name
    || normalizedEmail.split("@")[0]
    || "Google uživatel"
  ).trim();

  if (!googleSub || !normalizedEmail) {
    throw new Error("Google profil neobsahuje potřebné údaje.");
  }

  let user = await findUserByGoogleSub(googleSub);

  if (user) {
    return user;
  }

  user = await findUserByEmail(normalizedEmail);

  if (user) {
    const conflictingGoogleUser = await findUserByGoogleSub(googleSub);

    if (conflictingGoogleUser && Number(conflictingGoogleUser.id) !== Number(user.id)) {
      throw new Error("Tento Google účet je už propojený s jiným profilem.");
    }

    await linkGoogleIdentityToUser({
      userId: user.id,
      googleSub
    });

    return findUserById(user.id);
  }

  const randomPasswordHash = await bcrypt.hash(crypto.randomUUID(), 10);
  const createdUser = await createGoogleUser({
    name: displayName,
    email: normalizedEmail,
    passwordHash: randomPasswordHash,
    googleSub,
    role: "poptavajici"
  });

  return findUserById(createdUser.id);
}

let googlePassportStrategyConfigured = false;

function ensureGooglePassportStrategyConfigured() {
  if (googlePassportStrategyConfigured) {
    return;
  }

  const config = getGoogleOAuthConfig();

  if (!config.enabled) {
    return;
  }

  passport.use("google", new GoogleStrategy({
    clientID: config.clientId,
    clientSecret: config.clientSecret,
    callbackURL: config.redirectUri,
    issuer: "https://accounts.google.com",
    authorizationURL: config.authUrl,
    tokenURL: config.tokenUrl,
    userInfoURL: config.userInfoUrl,
    scope: ["openid", "email", "profile"]
  }, async (issuer, profile, done) => {
    try {
      const user = await resolveGoogleUser(profile);
      return done(null, user);
    } catch (error) {
      return done(error);
    }
  }));

  googlePassportStrategyConfigured = true;
}

function getVerificationExpiryDate() {
  return new Date(Date.now() + verificationCodeTtlMinutes * 60 * 1000);
}

function getPhoneVerificationExpiryDate() {
  return new Date(Date.now() + phoneVerificationCodeTtlMinutes * 60 * 1000);
}

function getPasswordResetExpiryDate() {
  return new Date(Date.now() + passwordResetTokenTtlMinutes * 60 * 1000);
}

function hashPhoneVerificationCode(code) {
  return crypto.createHash("sha256").update(`phone:${String(code)}`).digest("hex");
}

function isPhoneVerifiedForCurrentNumber(user) {
  return Boolean(
    user?.phone_verified_at
    && user?.phone_normalized
    && user?.phone_verified_number
    && String(user.phone_normalized) === String(user.phone_verified_number)
  );
}

function isPhoneVerificationDebugMode() {
  if (process.env.PHONE_VERIFICATION_DEBUG !== undefined) {
    return String(process.env.PHONE_VERIFICATION_DEBUG).toLowerCase() === "true";
  }

  return process.env.NODE_ENV !== "production";
}

async function issueVerificationCode(user) {
  const code = generateVerificationCode();
  const expiresAt = getVerificationExpiryDate();

  await invalidateActiveEmailVerificationCodes(user.id);
  await createEmailVerificationCode({
    userId: user.id,
    codeHash: hashVerificationCode(code),
    expiresAt
  });

  return {
    code,
    expiresAt
  };
}

async function issuePhoneVerificationCode(user) {
  const code = generateVerificationCode();
  const expiresAt = getPhoneVerificationExpiryDate();

  await invalidateActivePhoneVerificationCodes(user.id);
  await createPhoneVerificationCode({
    userId: user.id,
    phoneNormalized: user.phone_normalized,
    codeHash: hashPhoneVerificationCode(code),
    expiresAt
  });

  return {
    code,
    expiresAt
  };
}

async function sendVerificationEmail(user, code, expiresAt) {
  const expiresLabel = expiresAt.toLocaleTimeString("cs-CZ", {
    hour: "2-digit",
    minute: "2-digit"
  });

  await sendMail({
    to: user.email,
    subject: "Ověřovací kód pro Barber Go Home",
    text: `Ahoj ${user.name},\n\nověřovací kód pro Barber Go Home je ${code}.\nPlatí do ${expiresLabel} a vyprší za ${verificationCodeTtlMinutes} minut.\n`,
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1f2937;">
        <h1 style="font-size: 20px; margin-bottom: 12px;">Ověření e-mailu</h1>
        <p>Ahoj ${user.name.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")},</p>
        <p>Zadej v aplikaci tento kód:</p>
        <p style="font-size: 32px; letter-spacing: 6px; font-weight: 700; margin: 20px 0;">${code}</p>
        <p>Kód platí do ${expiresLabel} a vyprší za ${verificationCodeTtlMinutes} minut.</p>
      </div>
    `
  });
}

function buildPasswordResetUrl(token) {
  return `${getAppUrl()}/reset-password?token=${encodeURIComponent(token)}`;
}

function maskEmailAddress(email) {
  const normalized = String(email || "").trim();
  const [localPart, domain] = normalized.split("@");

  if (!localPart || !domain) {
    return normalized;
  }

  if (localPart.length <= 2) {
    return `${localPart.charAt(0) || ""}*@${domain}`;
  }

  return `${localPart.slice(0, 2)}***@${domain}`;
}

async function issuePasswordResetToken(user) {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = getPasswordResetExpiryDate();

  await invalidateActivePasswordResetTokens(user.id);
  await createPasswordResetToken({
    userId: user.id,
    tokenHash: hashPasswordResetToken(token),
    expiresAt
  });

  return {
    token,
    expiresAt
  };
}

async function sendPasswordResetEmail(user, token, expiresAt) {
  const resetUrl = buildPasswordResetUrl(token);
  const expiresLabel = expiresAt.toLocaleTimeString("cs-CZ", {
    hour: "2-digit",
    minute: "2-digit"
  });

  await sendMail({
    to: user.email,
    subject: "Reset hesla pro Barber Go Home",
    text: `Ahoj ${user.name},\n\npro změnu hesla otevři tento odkaz:\n${resetUrl}\n\nOdkaz platí do ${expiresLabel} a vyprší za ${passwordResetTokenTtlMinutes} minut.\n`,
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1f2937;">
        <h1 style="font-size: 20px; margin-bottom: 12px;">Reset hesla</h1>
        <p>Ahoj ${user.name.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")},</p>
        <p>Klikni na tlačítko níže a nastav si nové heslo:</p>
        <p style="margin: 22px 0;">
          <a href="${resetUrl}" style="display: inline-block; padding: 12px 18px; border-radius: 10px; background: #c9a84c; color: #0d0d10; font-weight: 700; text-decoration: none;">Změnit heslo</a>
        </p>
        <p>Pokud tlačítko nefunguje, otevři tento odkaz:</p>
        <p><a href="${resetUrl}">${resetUrl}</a></p>
        <p>Odkaz platí do ${expiresLabel} a vyprší za ${passwordResetTokenTtlMinutes} minut.</p>
      </div>
    `
  });
}

router.get("/api/auth/google/start", (req, res) => {
  const config = getGoogleOAuthConfig();
  const next = normalizeNextPath(req.query.next || "/profil");

  if (!config.enabled) {
    return res.redirect(buildGoogleAuthRedirectUrl(req, "error", {
      next,
      message: "Google přihlášení teď není dostupné."
    }));
  }

  ensureGooglePassportStrategyConfigured();
  req.session[googleAuthSessionKey] = {
    next
  };

  return passport.authenticate("google", {
    session: false,
    scope: ["openid", "email", "profile"],
    prompt: "select_account",
    state: true
  })(req, res);
});

router.get("/api/auth/google/callback", async (req, res) => {
  const stored = req.session[googleAuthSessionKey] || null;
  const next = normalizeNextPath(stored?.next || req.query.next || "/profil");
  delete req.session[googleAuthSessionKey];
  delete req.session[twoFactorSetupSessionKey];

  ensureGooglePassportStrategyConfigured();

  if (!getGoogleOAuthConfig().enabled) {
    return res.redirect(buildGoogleAuthRedirectUrl(req, "error", {
      next,
      message: "Google přihlášení teď není dostupné."
    }));
  }

  return passport.authenticate("google", { session: false }, async (error, user) => {
    if (error || !user) {
      return res.redirect(buildGoogleAuthRedirectUrl(req, "error", {
        next,
        message: error?.message || "Google přihlášení se nepodařilo dokončit."
      }));
    }

    try {
      if (user.two_factor_enabled && user.two_factor_secret) {
        const trustedDeviceToken = readCookieValue(req, twoFactorTrustCookieName);

        if (trustedDeviceToken && verifyTwoFactorTrustToken(user, trustedDeviceToken)) {
          await startAuthenticatedSession(req, user.id);
          return res.redirect(next);
        }

        if (trustedDeviceToken) {
          clearTwoFactorTrustCookie(res);
        }

        await startPendingTwoFactorSession(req, user.id);
        return res.redirect(buildGoogleAuthRedirectUrl(req, "pending", {
          next,
          step: "2fa"
        }));
      }

      await startAuthenticatedSession(req, user.id);
      return res.redirect(next);
    } catch (sessionError) {
      return res.redirect(buildGoogleAuthRedirectUrl(req, "error", {
        next,
        message: "Přihlášení se nepodařilo dokončit."
      }));
    }
  })(req, res);
});

router.get("/api/me", (req, res) => {
  if (!req.user) {
    return res.status(401).json({
      authenticated: false
    });
  }

  const phoneVerified = isPhoneVerifiedForCurrentNumber(req.user);
  const {
    two_factor_secret: _twoFactorSecret,
    phone_verified_number: _phoneVerifiedNumber,
    ...safeUser
  } = req.user;

  return res.json({
    authenticated: true,
    user: {
      ...safeUser,
      emailVerified: !isEmailVerificationRequired() || Boolean(safeUser.email_verified_at),
      isAdmin: Boolean(safeUser.is_admin),
      twoFactorEnabled: Boolean(safeUser.two_factor_enabled),
      phoneVerified,
      trustBadges: {
        emailVerified: !isEmailVerificationRequired() || Boolean(safeUser.email_verified_at),
        phoneVerified,
        verifiedBarber: safeUser.role === "nabizejici" && safeUser.verification_status === "approved"
      }
    }
  });
});

router.get("/api/providers", async (req, res) => {
  try {
    const providers = await listProviderProfiles();
    return res.json({
      providers: providers.map((provider) => ({
        ...provider,
        phone: null,
        email: null
      }))
    });
  } catch (error) {
    return res.status(500).json({
      message: "Nepodařilo se načíst profily Barberů."
    });
  }
});

router.get("/api/providers/:userId", async (req, res) => {
  try {
    const profile = await findProviderProfileByUserId(req.params.userId);

    if (!profile) {
      return res.status(404).json({
      message: "Profil Barbera nebyl nalezen."
      });
    }

    return res.json({
      profile: {
        ...profile,
        phone: null,
        email: null
      }
    });
  } catch (error) {
    return res.status(500).json({
      message: "Nepodařilo se načíst profil Barbera."
    });
  }
});

router.post("/api/register", authWriteRateLimit, async (req, res) => {
  const {
    name,
    email,
    password,
    role,
    phone,
    city,
    bio,
    travelKm,
    serviceArea,
    profilePhotoDataUrl
  } = req.body;
  const normalizedEmail = (email || "").trim().toLowerCase();
  const trimmedName = (name || "").trim();

  if (!trimmedName || !normalizedEmail || !password || !allowedRoles.includes(role)) {
    return res.status(400).json({
      message: "Vyplň všechna pole a zvol platnou roli."
    });
  }

  if (!isValidEmail(normalizedEmail)) {
    return res.status(400).json({
      message: "Zadej platný e-mail."
    });
  }

  const passwordError = validatePassword(password);

  if (passwordError) {
    return res.status(400).json({
      message: passwordError
    });
  }

  if (role === "nabizejici") {
    if (phone && !isValidPhone(phone)) {
      return res.status(400).json({
        message: "Zadej platné telefonní číslo."
      });
    }

    // Fotku validujeme dřív, než vznikne uživatel — jinak by po jejím odmítnutí
    // zůstal v DB účet, na který se už nedá znovu zaregistrovat.
    if (profilePhotoDataUrl && !isValidImageDataUrl(profilePhotoDataUrl)) {
      return res.status(400).json({
        message: "Profilová fotka musí být JPG, PNG nebo WEBP."
      });
    }
  }

  try {
    const existingUser = await findUserByEmail(normalizedEmail);

    if (existingUser) {
      return res.status(409).json({
        message: "Uzivatel s timto e-mailem uz existuje."
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    // Geokódování je síťové volání (vrací null místo výjimky) — drží se mimo transakci.
    const coordinates = role === "nabizejici"
      ? await geocodeCityCoordinates((city || "").trim())
      : null;

    // Fotka se zapisuje na disk až po COMMITu, aby ROLLBACK nenechával osiřelé soubory.
    let savedProfilePhotoUrl = null;
    const client = await pool.connect();
    let user = null;

    try {
      await client.query("BEGIN");

      user = await createUser({
        name: trimmedName,
        email: normalizedEmail,
        passwordHash,
        role,
        client
      });

      if (role === "nabizejici") {
        await upsertProviderProfile({
          userId: user.id,
          phone: (phone || "").trim(),
          phoneNormalized: normalizePhone(phone),
          profilePhotoUrl: null,
          bio: (bio || "").trim(),
          city: (city || "").trim(),
          latitude: coordinates?.latitude ?? null,
          longitude: coordinates?.longitude ?? null,
          travelKm: travelKm === undefined || travelKm === null || travelKm === "" ? null : Number(travelKm),
          serviceArea: (serviceArea || "").trim(),
          client
        });
      }

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    if (role === "nabizejici" && profilePhotoDataUrl) {
      try {
        savedProfilePhotoUrl = await saveProfilePhotoFromDataUrl(profilePhotoDataUrl);
        await upsertProviderProfile({
          userId: user.id,
          phone: (phone || "").trim(),
          phoneNormalized: normalizePhone(phone),
          profilePhotoUrl: savedProfilePhotoUrl,
          bio: (bio || "").trim(),
          city: (city || "").trim(),
          latitude: coordinates?.latitude ?? null,
          longitude: coordinates?.longitude ?? null,
          travelKm: travelKm === undefined || travelKm === null || travelKm === "" ? null : Number(travelKm),
          serviceArea: (serviceArea || "").trim()
        });
      } catch (_) {
        // Účet je platný i bez fotky — uživatel si ji nahraje z profilu.
        savedProfilePhotoUrl = null;
      }
    }

    let verificationEmailSent = false;
    let requiresEmailVerification = isEmailVerificationRequired();

    if (requiresEmailVerification) {
      verificationEmailSent = true;
      const { code, expiresAt } = await issueVerificationCode(user);

      try {
        await sendVerificationEmail(user, code, expiresAt);
      } catch (error) {
        verificationEmailSent = false;
      }
    }

    await startAuthenticatedSession(req, user.id);
    return res.status(201).json({
      message: requiresEmailVerification
        ? verificationEmailSent
          ? "Registrace proběhla. Poslali jsme ti ověřovací kód na e-mail."
          : "Registrace proběhla, ale e-mail se nepodařilo odeslat. Zkus si nechat poslat nový kód."
        : "Registrace proběhla úspěšně.",
      user,
      requiresEmailVerification,
      verificationEmailSent,
      requiresProviderApproval: role === "nabizejici"
    });
  } catch (error) {
    return res.status(500).json({
      message: "Registraci se nepodařilo dokončit."
    });
  }
});

router.post("/api/login", authWriteRateLimit, async (req, res) => {
  const normalizedEmail = (req.body.email || "").trim().toLowerCase();
  const password = req.body.password || "";

  if (!normalizedEmail || !password) {
    return res.status(400).json({
      message: "Vyplň e-mail i heslo."
    });
  }

  if (!isValidEmail(normalizedEmail)) {
    return res.status(400).json({
      message: "Zadej platný e-mail."
    });
  }

  try {
    const user = await findUserByEmail(normalizedEmail);

    if (!user) {
      return res.status(401).json({
        message: "Špatný e-mail nebo heslo."
      });
    }

    const isPasswordValid = await bcrypt.compare(password, user.password_hash);

    if (!isPasswordValid) {
      return res.status(401).json({
        message: "Špatný e-mail nebo heslo."
      });
    }

    delete req.session[twoFactorSetupSessionKey];

    if (user.two_factor_enabled && user.two_factor_secret) {
      const trustedDeviceToken = readCookieValue(req, twoFactorTrustCookieName);

      if (trustedDeviceToken && verifyTwoFactorTrustToken(user, trustedDeviceToken)) {
        await startAuthenticatedSession(req, user.id);
        return res.json({
          message: !isEmailVerificationRequired() || user.email_verified_at
            ? "Přihlášení proběhlo úspěšně."
            : "Přihlášení proběhlo. Dokonči ověření e-mailu kódem z registrace.",
          requiresEmailVerification: isEmailVerificationRequired() && !user.email_verified_at,
          trustedDevice: true
        });
      }

      if (trustedDeviceToken) {
        clearTwoFactorTrustCookie(res);
      }

      await startPendingTwoFactorSession(req, user.id);
      return res.json({
        message: "Zadej kód z autentikátoru.",
        requiresTwoFactor: true
      });
    }

    await startAuthenticatedSession(req, user.id);
    return res.json({
      message: !isEmailVerificationRequired() || user.email_verified_at
        ? "Přihlášení proběhlo úspěšně."
        : "Přihlášení proběhlo. Dokonči ověření e-mailu kódem z registrace.",
      requiresEmailVerification: isEmailVerificationRequired() && !user.email_verified_at
    });
  } catch (error) {
    return res.status(500).json({
      message: "Přihlášení se nepodařilo."
    });
  }
});

router.post("/api/2fa/login-verify", authWriteRateLimit, async (req, res) => {
  const pendingUserId = req.session[twoFactorLoginSessionKey];
  const token = String(req.body.token || "").trim();
  const trustDevice = req.body.trustDevice === true
    || req.body.trustDevice === "true"
    || req.body.trustDevice === "1"
    || req.body.trustDevice === "on";

  if (!pendingUserId) {
    return res.status(400).json({
      message: "Přihlašovací 2FA relace už vypršela. Začni přihlášení znovu."
    });
  }

  if (!/^\d{6}$/.test(token)) {
    return res.status(400).json({
      message: "Zadej šestimístný kód z autentikátoru."
    });
  }

  try {
    const pendingUser = await findUserById(pendingUserId);

    if (!pendingUser?.two_factor_enabled || !pendingUser?.two_factor_secret) {
      delete req.session[twoFactorLoginSessionKey];
      return res.status(400).json({
        message: "2FA už pro tento účet není aktivní. Přihlas se znovu."
      });
    }

    if (!(await verifyTwoFactorToken(pendingUser.two_factor_secret, token))) {
      return res.status(401).json({
        message: "Kód z autentikátoru není platný."
      });
    }

    await startAuthenticatedSession(req, pendingUser.id);

    if (trustDevice) {
      setTwoFactorTrustCookie(res, pendingUser);
    }

    return res.json({
      message: !isEmailVerificationRequired() || pendingUser.email_verified_at
        ? "Přihlášení proběhlo úspěšně."
        : "Přihlášení proběhlo. Dokonči ověření e-mailu kódem z registrace.",
      requiresEmailVerification: isEmailVerificationRequired() && !pendingUser.email_verified_at,
      trustedDevice: trustDevice
    });
  } catch (error) {
    return res.status(500).json({
      message: "2FA ověření se nepodařilo dokončit."
    });
  }
});

router.post("/api/2fa/setup", requireVerifiedUser, authWriteRateLimit, async (req, res) => {
  if (req.user.two_factor_enabled) {
    return res.status(400).json({
      message: "2FA už je pro tento účet zapnuté."
    });
  }

  try {
    const secret = generateTwoFactorSecret();
    const otpAuthUrl = buildTwoFactorOtpAuthUrl(req.user, secret);
    const qrCodeDataUrl = await createTwoFactorQrCodeDataUrl(otpAuthUrl);

    req.session[twoFactorSetupSessionKey] = secret;

    return res.json({
      message: "Naskenuj QR kód v autentikátoru a potvrď šestimístným kódem.",
      secret,
      otpAuthUrl,
      qrCodeDataUrl
    });
  } catch (error) {
    return res.status(500).json({
      message: "2FA nastavení se nepodařilo připravit."
    });
  }
});

router.post("/api/phone-verification/request", requireVerifiedUser, authWriteRateLimit, async (req, res) => {
  if (!req.user.phone || !req.user.phone_normalized || !isValidPhone(req.user.phone)) {
    return res.status(400).json({
      message: "Nejdřív vyplň platné telefonní číslo v profilu."
    });
  }

  if (isPhoneVerifiedForCurrentNumber(req.user)) {
    return res.json({
      message: "Telefon už je ověřený.",
      phoneVerified: true
    });
  }

  try {
    const latestCode = await findLatestPhoneVerificationCode(req.user.id);

    if (latestCode?.created_at) {
      const secondsSinceLastCode = Math.floor((Date.now() - new Date(latestCode.created_at).getTime()) / 1000);

      if (secondsSinceLastCode < resendCooldownSeconds) {
        return res.status(429).json({
          message: `Nový kód můžeš poslat znovu za ${resendCooldownSeconds - secondsSinceLastCode} s.`
        });
      }
    }

    const { code } = await issuePhoneVerificationCode(req.user);

    return res.json({
      message: isPhoneVerificationDebugMode()
        ? "Ověřovací kód pro telefon je připravený. V development režimu ho vidíš přímo tady."
        : "Ověřovací kód pro telefon je připravený.",
      phoneVerified: false,
      deliveryMode: isPhoneVerificationDebugMode() ? "debug" : "unconfigured",
      devCode: isPhoneVerificationDebugMode() ? code : undefined
    });
  } catch (error) {
    return res.status(500).json({
      message: "Telefonní ověření se nepodařilo připravit."
    });
  }
});

router.post("/api/phone-verification/verify", requireVerifiedUser, authWriteRateLimit, async (req, res) => {
  const code = String(req.body.code || "").trim();

  if (!req.user.phone || !req.user.phone_normalized || !isValidPhone(req.user.phone)) {
    return res.status(400).json({
      message: "Nejdřív vyplň platné telefonní číslo v profilu."
    });
  }

  if (!/^\d{6}$/.test(code)) {
    return res.status(400).json({
      message: "Zadej šestimístný kód pro telefon."
    });
  }

  try {
    const matchedCode = await consumePhoneVerificationCode({
      userId: req.user.id,
      phoneNormalized: req.user.phone_normalized,
      codeHash: hashPhoneVerificationCode(code)
    });

    if (!matchedCode) {
      return res.status(400).json({
        message: "Telefonní kód není platný nebo už vypršel."
      });
    }

    await markUserPhoneVerified({
      userId: req.user.id,
      phoneNormalized: req.user.phone_normalized
    });

    return res.json({
      message: "Telefon byl úspěšně ověřený.",
      phoneVerified: true
    });
  } catch (error) {
    return res.status(500).json({
      message: "Telefon se nepodařilo ověřit."
    });
  }
});

router.post("/api/2fa/enable", requireVerifiedUser, authWriteRateLimit, async (req, res) => {
  const secret = req.session[twoFactorSetupSessionKey];
  const token = String(req.body.token || "").trim();

  if (req.user.two_factor_enabled) {
    return res.status(400).json({
      message: "2FA už je pro tento účet zapnuté."
    });
  }

  if (!secret) {
    return res.status(400).json({
      message: "Nejdřív spusť nové nastavení 2FA."
    });
  }

  if (!/^\d{6}$/.test(token)) {
    return res.status(400).json({
      message: "Zadej šestimístný kód z autentikátoru."
    });
  }

  if (!(await verifyTwoFactorToken(secret, token))) {
    return res.status(400).json({
      message: "Kód z autentikátoru nesedí. Zkus to ještě jednou."
    });
  }

  try {
    await enableUserTwoFactor({
      userId: req.user.id,
      secret
    });
    delete req.session[twoFactorSetupSessionKey];

    if (req.user.is_admin) {
      await createAdminAuditLog({
        adminUserId: req.user.id,
        adminEmail: req.user.email,
        actionType: "two_factor_enabled",
        targetType: "user",
        targetId: req.user.id,
        metadata: {
          method: "totp"
        }
      });
    }

    return res.json({
      message: "Dvoufázové ověření je zapnuté.",
      twoFactorEnabled: true
    });
  } catch (error) {
    return res.status(500).json({
      message: "2FA se nepodařilo zapnout."
    });
  }
});

router.post("/api/2fa/disable", requireVerifiedUser, authWriteRateLimit, async (req, res) => {
  const token = String(req.body.token || "").trim();
  const password = String(req.body.password || "");

  if (!req.user.two_factor_enabled || !req.user.two_factor_secret) {
    return res.status(400).json({
      message: "2FA už je vypnuté."
    });
  }

  if (!/^\d{6}$/.test(token)) {
    return res.status(400).json({
      message: "Zadej šestimístný kód z autentikátoru."
    });
  }

  // Samotný TOTP kód nestačí — kdo se zmocní odemčeného zařízení s autentikátorem,
  // by jinak uměl 2FA vypnout bez znalosti hesla. req.user z findUserById hash nenese,
  // takže si účet musíme načíst znovu.
  const accountWithSecret = await findUserByEmail(req.user.email);
  const hasPassword = Boolean(accountWithSecret?.password_hash);

  // Účty přihlášené jen přes Google heslo nemají — těm by kontrola zamkla vypnutí 2FA.
  if (hasPassword) {
    if (!password) {
      return res.status(400).json({
        message: "Pro vypnutí 2FA zadej i svoje heslo."
      });
    }

    if (!(await bcrypt.compare(password, accountWithSecret.password_hash))) {
      return res.status(401).json({
        message: "Heslo nesedí."
      });
    }
  }

  if (!(await verifyTwoFactorToken(req.user.two_factor_secret, token))) {
    return res.status(400).json({
      message: "Kód z autentikátoru nesedí."
    });
  }

  try {
    await disableUserTwoFactor(req.user.id);
    delete req.session[twoFactorSetupSessionKey];
    clearTwoFactorTrustCookie(res);

    if (req.user.is_admin) {
      await createAdminAuditLog({
        adminUserId: req.user.id,
        adminEmail: req.user.email,
        actionType: "two_factor_disabled",
        targetType: "user",
        targetId: req.user.id,
        metadata: {
          method: "totp"
        }
      });
    }

    return res.json({
      message: "Dvoufázové ověření je vypnuté.",
      twoFactorEnabled: false
    });
  } catch (error) {
    return res.status(500).json({
      message: "2FA se nepodařilo vypnout."
    });
  }
});

router.post("/api/password-reset/request", authWriteRateLimit, async (req, res) => {
  const normalizedEmail = String(req.body.email || "").trim().toLowerCase();

  if (!normalizedEmail || !isValidEmail(normalizedEmail)) {
    return res.status(400).json({
      message: "Zadej platný e-mail."
    });
  }

  const genericMessage = "Pokud účet s tímto e-mailem existuje, poslali jsme odkaz pro reset hesla.";

  try {
    const user = await findUserByEmail(normalizedEmail);

    if (!user) {
      return res.json({
        message: genericMessage
      });
    }

    const latestToken = await findLatestPasswordResetToken(user.id);

    if (latestToken?.created_at) {
      const secondsSinceLastToken = Math.floor((Date.now() - new Date(latestToken.created_at).getTime()) / 1000);

      if (secondsSinceLastToken < resendCooldownSeconds) {
        return res.status(429).json({
          message: `Nový reset odkaz můžeš poslat znovu za ${resendCooldownSeconds - secondsSinceLastToken} s.`
        });
      }
    }

    const { token, expiresAt } = await issuePasswordResetToken(user);

    if (process.env.NODE_ENV !== "production" && String(process.env.MAIL_ENABLED || "").toLowerCase() !== "true") {
      return res.json({
        message: genericMessage,
        deliveryMode: "dev-link",
        devResetUrl: buildPasswordResetUrl(token)
      });
    }

    await sendPasswordResetEmail(user, token, expiresAt);

    return res.json({
      message: genericMessage,
      deliveryMode: "email"
    });
  } catch (error) {
    return res.status(500).json({
      message: "Reset hesla se nepodařilo připravit."
    });
  }
});

router.post("/api/password-reset/inspect", authWriteRateLimit, async (req, res) => {
  const tokenHash = hashPasswordResetToken(String(req.body.token || "").trim());

  try {
    const resetToken = await findActivePasswordResetTokenByHash(tokenHash);

    if (!resetToken) {
      return res.status(400).json({
        message: "Reset odkaz není platný nebo už vypršel."
      });
    }

    return res.json({
      valid: true,
      email: maskEmailAddress(resetToken.email),
      requiresTwoFactor: Boolean(resetToken.two_factor_enabled && resetToken.two_factor_secret),
      twoFactorVerified: Boolean(resetToken.two_factor_verified_at)
    });
  } catch (error) {
    return res.status(500).json({
      message: "Reset odkaz se nepodařilo ověřit."
    });
  }
});

router.post("/api/password-reset/verify-2fa", authWriteRateLimit, async (req, res) => {
  const rawToken = String(req.body.token || "").trim();
  const token = String(req.body.code || "").trim();
  const tokenHash = hashPasswordResetToken(rawToken);

  if (!/^\d{6}$/.test(token)) {
    return res.status(400).json({
      message: "Zadej šestimístný kód z autentikátoru."
    });
  }

  try {
    const resetToken = await findActivePasswordResetTokenByHash(tokenHash);

    if (!resetToken) {
      return res.status(400).json({
        message: "Reset odkaz není platný nebo už vypršel."
      });
    }

    if (!resetToken.two_factor_enabled || !resetToken.two_factor_secret) {
      return res.status(400).json({
        message: "Pro tento účet není 2FA potřeba."
      });
    }

    if (!(await verifyTwoFactorToken(resetToken.two_factor_secret, token))) {
      return res.status(401).json({
        message: "Kód z autentikátoru není platný."
      });
    }

    await markPasswordResetTwoFactorVerified(tokenHash);

    return res.json({
      message: "2FA ověření proběhlo úspěšně.",
      twoFactorVerified: true
    });
  } catch (error) {
    return res.status(500).json({
      message: "2FA ověření resetu hesla se nepodařilo."
    });
  }
});

router.post("/api/password-reset/complete", authWriteRateLimit, async (req, res) => {
  const rawToken = String(req.body.token || "").trim();
  const password = String(req.body.password || "");
  const tokenHash = hashPasswordResetToken(rawToken);
  const passwordError = validatePassword(password);

  if (passwordError) {
    return res.status(400).json({
      message: passwordError
    });
  }

  try {
    const resetToken = await findActivePasswordResetTokenByHash(tokenHash);

    if (!resetToken) {
      return res.status(400).json({
        message: "Reset odkaz není platný nebo už vypršel."
      });
    }

    if (resetToken.two_factor_enabled && resetToken.two_factor_secret && !resetToken.two_factor_verified_at) {
      return res.status(403).json({
        message: "Nejdřív ověř kód z autentikátoru.",
        requiresTwoFactor: true
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await consumePasswordResetToken({
      tokenHash,
      passwordHash,
      requireTwoFactorVerified: true
    });

    if (!result) {
      return res.status(400).json({
        message: "Reset odkaz není platný nebo už vypršel."
      });
    }

    if (result.requiresTwoFactor) {
      return res.status(403).json({
        message: "Nejdřív ověř kód z autentikátoru.",
        requiresTwoFactor: true
      });
    }

    // Kdo si mění heslo kvůli útočníkovi v účtu, musí ho tím taky vyhodit.
    await deleteSessionsForUser(result.userId);
    clearTwoFactorTrustCookie(res);

    return res.json({
      message: "Heslo bylo úspěšně změněné."
    });
  } catch (error) {
    return res.status(500).json({
      message: "Heslo se nepodařilo změnit."
    });
  }
});

router.post("/api/verify-email", requireUser, async (req, res) => {
  if (!isEmailVerificationRequired()) {
    return res.status(404).json({
      message: "Ověření e-mailu je teď vypnuté."
    });
  }

  if (req.user.email_verified_at) {
    return res.json({
      message: "E-mail už je ověřený."
    });
  }

  const code = String(req.body.code || "").trim();

  if (!/^\d{6}$/.test(code)) {
    return res.status(400).json({
      message: "Zadej šestimístný ověřovací kód."
    });
  }

  try {
    const matchedCode = await consumeEmailVerificationCode({
      userId: req.user.id,
      codeHash: hashVerificationCode(code)
    });

    if (!matchedCode) {
      return res.status(400).json({
        message: "Kód není platný nebo už vypršel."
      });
    }

    const user = await markUserEmailVerified(req.user.id);

    return res.json({
      message: "E-mail byl úspěšně ověřený.",
      user,
      verified: true
    });
  } catch (error) {
    return res.status(500).json({
      message: "E-mail se nepodařilo ověřit."
    });
  }
});

router.post("/api/resend-verification-code", requireUser, async (req, res) => {
  if (!isEmailVerificationRequired()) {
    return res.status(404).json({
      message: "Ověření e-mailu je teď vypnuté."
    });
  }

  if (req.user.email_verified_at) {
    return res.json({
      message: "E-mail už je ověřený."
    });
  }

  try {
    const latestCode = await findLatestEmailVerificationCode(req.user.id);

    if (latestCode?.created_at) {
      const secondsSinceLastCode = Math.floor((Date.now() - new Date(latestCode.created_at).getTime()) / 1000);

      if (secondsSinceLastCode < resendCooldownSeconds) {
        return res.status(429).json({
          message: `Nový kód můžeš poslat znovu za ${resendCooldownSeconds - secondsSinceLastCode} s.`
        });
      }
    }

    const { code, expiresAt } = await issueVerificationCode(req.user);
    await sendVerificationEmail(req.user, code, expiresAt);

    return res.json({
      message: "Poslali jsme nový ověřovací kód.",
      resent: true
    });
  } catch (error) {
    return res.status(500).json({
      message: "Nový ověřovací kód se nepodařilo odeslat."
    });
  }
});

router.post("/api/provider-photo-upload", requireVerifiedUser, async (req, res) => {
  if (req.user.role !== "nabizejici") {
    return res.status(403).json({
      message: "Profilovou fotku může nahrát jen Barber."
    });
  }

  try {
    const profilePhotoUrl = await saveProfilePhotoFromDataUrl(req.body.imageDataUrl);
    const currentProfile = await findProviderProfileByUserIdForOwner(req.user.id);
    const profile = await upsertProviderProfile({
      userId: req.user.id,
      phone: currentProfile?.phone || "",
      phoneNormalized: currentProfile?.phone_normalized || normalizePhone(currentProfile?.phone || ""),
      profilePhotoUrl,
      bio: currentProfile?.bio || "",
      city: currentProfile?.city || "",
      latitude: null,
      longitude: null,
      travelKm: currentProfile?.travel_km ?? null,
      serviceArea: currentProfile?.service_area || ""
    });

    return res.json({
      message: "Profilová fotka byla nahrána.",
      profile
    });
  } catch (error) {
    return res.status(400).json({
      message: error.message || "Profilovou fotku se nepodařilo nahrát."
    });
  }
});

router.post("/api/logout", (req, res) => {
  delete req.session[twoFactorLoginSessionKey];
  delete req.session[twoFactorSetupSessionKey];
  delete req.session[googleAuthSessionKey];
  req.session.destroy(() => {
    res.json({
      message: "Odhlášení proběhlo úspěšně."
    });
  });
});

module.exports = router;
