const otplib = require("otplib");
const QRCode = require("qrcode");

const issuer = "Barber Go Home";

function getTwoFactorAccountLabel(user) {
  const email = String(user?.email || "").trim().toLowerCase();
  return email || `user-${user?.id || "unknown"}`;
}

function generateTwoFactorSecret() {
  return otplib.generateSecret();
}

function buildTwoFactorOtpAuthUrl(user, secret) {
  return otplib.generateURI({
    issuer,
    label: getTwoFactorAccountLabel(user),
    secret
  });
}

async function createTwoFactorQrCodeDataUrl(otpAuthUrl) {
  return QRCode.toDataURL(otpAuthUrl, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 280
  });
}

async function verifyTwoFactorToken(secret, token) {
  const result = await otplib.verify({
    token: String(token || "").trim(),
    secret: String(secret || ""),
    strategy: "totp",
    period: 30
  });

  return Boolean(result?.valid);
}

module.exports = {
  buildTwoFactorOtpAuthUrl,
  createTwoFactorQrCodeDataUrl,
  generateTwoFactorSecret,
  verifyTwoFactorToken
};
