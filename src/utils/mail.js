const nodemailer = require("nodemailer");

let transporter;

function isMailEnabled() {
  return String(process.env.MAIL_ENABLED || "").toLowerCase() === "true";
}

function toBoolean(value, fallback = false) {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  return String(value).toLowerCase() === "true";
}

function getMailConfig() {
  return {
    enabled: isMailEnabled(),
    host: process.env.MAIL_HOST || "localhost",
    port: Number(process.env.MAIL_PORT || 1025),
    secure: toBoolean(process.env.MAIL_SECURE, false),
    user: process.env.MAIL_USER || "",
    pass: process.env.MAIL_PASS || "",
    from: process.env.MAIL_FROM || "Barber Go Home <noreply@localhost>",
    uiUrl: process.env.MAIL_UI_URL || "http://localhost:8025"
  };
}

function getTransporter() {
  if (transporter) {
    return transporter;
  }

  const config = getMailConfig();

  if (!config.enabled) {
    throw new Error("Mail service není zapnutá.");
  }

  transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.user
      ? {
          user: config.user,
          pass: config.pass
        }
      : undefined
  });

  return transporter;
}

async function sendMail({ to, subject, text, html }) {
  const config = getMailConfig();

  if (!config.enabled) {
    throw new Error("Mail service není zapnutá.");
  }

  const info = await getTransporter().sendMail({
    from: config.from,
    to,
    subject,
    text,
    html
  });

  return {
    messageId: info.messageId,
    accepted: info.accepted || [],
    rejected: info.rejected || []
  };
}

module.exports = {
  getMailConfig,
  isMailEnabled,
  sendMail
};
