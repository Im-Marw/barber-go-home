const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[+\d][\d\s()-]{7,20}$/;
const IMAGE_DATA_URL_PATTERN = /^data:image\/(png|jpeg|jpg|webp);base64,/i;
const VERIFICATION_FILE_DATA_URL_PATTERN = /^data:(image\/(png|jpeg|jpg|webp)|application\/pdf);base64,/i;
const OFFER_MEDIA_DATA_URL_PATTERN = /^data:(image\/(png|jpeg|jpg|webp)|video\/(mp4|webm|quicktime));base64,/i;
const VERIFICATION_VIDEO_DATA_URL_PATTERN = /^data:video\/(mp4|webm|quicktime);base64,/i;
const CHAT_IMAGE_DATA_URL_PATTERN = /^data:image\/(png|jpeg|jpg|webp);base64,/i;
const ICO_PATTERN = /^\d{8}$/;

function isValidEmail(email) {
  return EMAIL_PATTERN.test(String(email || "").trim().toLowerCase());
}

function validatePassword(password) {
  const value = String(password || "");

  if (value.length < 8) {
    return "Heslo musí mít alespoň 8 znaků.";
  }

  return null;
}

function isValidPhone(phone) {
  if (!phone) {
    return false;
  }

  return PHONE_PATTERN.test(String(phone).trim());
}

function normalizePhone(phone) {
  const raw = String(phone || "").trim();

  if (!raw) {
    return "";
  }

  let normalized = raw.replace(/[()\s-]+/g, "");

  if (normalized.startsWith("00")) {
    normalized = `+${normalized.slice(2)}`;
  }

  if (!normalized.startsWith("+")) {
    normalized = normalized.replace(/[^\d]/g, "");
  } else {
    normalized = `+${normalized.slice(1).replace(/[^\d]/g, "")}`;
  }

  return normalized;
}

function isValidLatitude(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= -90 && parsed <= 90;
}

function isValidLongitude(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= -180 && parsed <= 180;
}

const UPLOADED_PHOTO_PATH_PATTERN = /^\/uploads\/profile-photos\/[A-Za-z0-9._-]+$/;

function isValidImageDataUrl(value) {
  return IMAGE_DATA_URL_PATTERN.test(String(value || ""));
}

function isValidUploadedPhotoPath(value) {
  const normalized = String(value || "").trim();

  if (!normalized) {
    return true;
  }

  if (normalized.includes("\\") || normalized.includes("..")) {
    return false;
  }

  return UPLOADED_PHOTO_PATH_PATTERN.test(normalized);
}

function isValidVerificationFileDataUrl(value) {
  return VERIFICATION_FILE_DATA_URL_PATTERN.test(String(value || ""));
}

function isValidOfferMediaDataUrl(value) {
  return OFFER_MEDIA_DATA_URL_PATTERN.test(String(value || ""));
}

function isValidVerificationVideoDataUrl(value) {
  return VERIFICATION_VIDEO_DATA_URL_PATTERN.test(String(value || ""));
}

function isValidChatImageDataUrl(value) {
  return CHAT_IMAGE_DATA_URL_PATTERN.test(String(value || ""));
}

function isValidIco(value) {
  if (!value) {
    return false;
  }

  return ICO_PATTERN.test(String(value).trim());
}

function normalizeOptionalNumber(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

// Meze pro číselné vstupy. Držíme je na jednom místě, ať se formuláře, routy
// i chybové hlášky nemůžou rozejít.
const OFFER_PRICE_LIMITS = { min: 0, max: 2000 };
const SERVICE_DURATION_LIMITS = { min: 15, max: 120 };
const SLOT_DURATION_LIMITS = { min: 15, max: 480 };

function isWithinRange(value, { min, max }) {
  const number = Number(value);

  return Number.isFinite(number) && number >= min && number <= max;
}

// Postgres INTEGER končí na 2147483647. Číslo nad tím projde přes Number.isInteger,
// ale dotaz na něm spadne chybou, ze které uživatel vyčte jen "chyba serveru".
const MAX_DATABASE_ID = 2147483647;

function isValidDatabaseId(value) {
  const id = Number(value);

  return Number.isInteger(id) && id > 0 && id <= MAX_DATABASE_ID;
}

module.exports = {
  OFFER_PRICE_LIMITS,
  SERVICE_DURATION_LIMITS,
  SLOT_DURATION_LIMITS,
  isWithinRange,
  MAX_DATABASE_ID,
  isValidDatabaseId,
  isValidEmail,
  isValidChatImageDataUrl,
  isValidIco,
  isValidImageDataUrl,
  isValidLatitude,
  isValidLongitude,
  isValidOfferMediaDataUrl,
  isValidPhone,
  isValidUploadedPhotoPath,
  isValidVerificationFileDataUrl,
  isValidVerificationVideoDataUrl,
  normalizePhone,
  normalizeOptionalNumber,
  validatePassword
};
