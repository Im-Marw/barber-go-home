const express = require("express");
const path = require("path");
const { isValidEmail } = require("../utils/validation");
const { getMailConfig, isMailEnabled, sendMail } = require("../utils/mail");
const { createRateLimitMiddleware } = require("../middleware/rateLimit");

const router = express.Router();
const devMailPage = path.join(__dirname, "..", "dev", "dev-mail.html");

// Explicitní opt-in. Dřív se gatovalo přes NODE_ENV !== "production", jenže
// docker-compose nastavuje NODE_ENV=development i na nasazených instancích,
// takže z /api/dev/test-email byl otevřený mail relay.
const devToolsEnabled = String(process.env.DEV_TOOLS_ENABLED || "").trim().toLowerCase() === "true";

const devMailRateLimit = createRateLimitMiddleware({
  keyPrefix: "dev-mail",
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  message: "Testovacích e-mailů je moc. Zkus to za chvíli."
});

function getAllowedMailDomains() {
  return String(process.env.DEV_MAIL_ALLOWED_DOMAINS || "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

function isAllowedTestRecipient(email) {
  const allowedDomains = getAllowedMailDomains();

  if (!allowedDomains.length) {
    return true;
  }

  const domain = String(email).split("@")[1] || "";
  return allowedDomains.includes(domain.toLowerCase());
}

// Cesty musí být vyjmenované: router je mountnutý v rootu (server.js: app.use(devRoutes)),
// takže gate bez cesty by 404oval úplně každý request v aplikaci.
router.use(["/dev", "/api/dev"], (req, res, next) => {
  if (!devToolsEnabled) {
    return res.status(404).json({
      message: "Tahle stránka je dostupná jen v lokálním vývoji."
    });
  }

  return next();
});

router.get("/dev/mail", (req, res) => {
  res.sendFile(devMailPage);
});

router.get("/api/dev/mail-status", (req, res) => {
  const config = getMailConfig();

  return res.json({
    enabled: config.enabled,
    from: config.from,
    uiUrl: config.uiUrl,
    host: config.host,
    port: config.port
  });
});

router.post("/api/dev/test-email", devMailRateLimit, async (req, res) => {
  const to = String(req.body.to || "").trim().toLowerCase();
  const subject = String(req.body.subject || "").trim() || "Test e-mail z localhostu";
  const message = String(req.body.message || "").trim() || "Tohle je testovací e-mail z lokálního Barber Go Home.";

  if (!to || !isValidEmail(to)) {
    return res.status(400).json({
      message: "Zadej platný cílový e-mail."
    });
  }

  if (!isAllowedTestRecipient(to)) {
    return res.status(400).json({
      message: "Na tuhle doménu se testovací e-maily posílat nesmí."
    });
  }

  if (!isMailEnabled()) {
    return res.status(503).json({
      message: "Mail service není zapnutá."
    });
  }

  try {
    const result = await sendMail({
      to,
      subject,
      text: `${message}\n\nOdesláno z lokální instance Barber Go Home.`,
      html: `
        <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1f2937;">
          <h1 style="font-size: 20px; margin-bottom: 12px;">Testovací e-mail</h1>
          <p>${message.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")}</p>
          <p style="margin-top: 18px; color: #6b7280;">Odesláno z lokální instance Barber Go Home.</p>
        </div>
      `
    });

    return res.json({
      message: "Testovací e-mail byl odeslán.",
      result,
      uiUrl: getMailConfig().uiUrl
    });
  } catch (error) {
    return res.status(500).json({
      message: "Testovací e-mail se nepodařilo odeslat."
    });
  }
});

module.exports = router;
