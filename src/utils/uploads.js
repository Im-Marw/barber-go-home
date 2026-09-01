const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");
const {
  isValidChatImageDataUrl,
  isValidImageDataUrl,
  isValidOfferMediaDataUrl,
  isValidVerificationFileDataUrl,
  isValidVerificationVideoDataUrl
} = require("./validation");

// Deklarovaný MIME z data: prefixu je jen tvrzení klienta. Bez kontroly obsahu jde
// pod hlavičkou "image/png" uložit cokoli — skript, HTML, spustitelný soubor.
function matchesSignature(buffer, bytes, offset = 0) {
  if (buffer.length < offset + bytes.length) {
    return false;
  }

  return bytes.every((byte, index) => byte === null || buffer[offset + index] === byte);
}

function isRiffContainer(buffer, fourCC) {
  return matchesSignature(buffer, [0x52, 0x49, 0x46, 0x46])
    && buffer.length >= 12
    && buffer.subarray(8, 12).toString("ascii") === fourCC;
}

function hasIsoBaseMediaBox(buffer) {
  // MP4 i MOV mají na offsetu 4 box "ftyp".
  return buffer.length >= 12 && buffer.subarray(4, 8).toString("ascii") === "ftyp";
}

const signatureCheckers = {
  "image/png": (buffer) => matchesSignature(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  "image/jpeg": (buffer) => matchesSignature(buffer, [0xff, 0xd8, 0xff]),
  "image/jpg": (buffer) => matchesSignature(buffer, [0xff, 0xd8, 0xff]),
  "image/webp": (buffer) => isRiffContainer(buffer, "WEBP"),
  "application/pdf": (buffer) => matchesSignature(buffer, [0x25, 0x50, 0x44, 0x46]),
  "video/mp4": hasIsoBaseMediaBox,
  "video/quicktime": hasIsoBaseMediaBox,
  "video/webm": (buffer) => matchesSignature(buffer, [0x1a, 0x45, 0xdf, 0xa3])
};

function assertBufferMatchesMimeType(buffer, mimeType) {
  const checker = signatureCheckers[String(mimeType).toLowerCase()];

  if (!checker) {
    throw new Error("Nepodporovaný typ souboru.");
  }

  if (!checker(buffer)) {
    throw new Error("Obsah souboru neodpovídá deklarovanému typu.");
  }
}

async function saveProfilePhotoFromDataUrl(dataUrl) {
  if (!isValidImageDataUrl(dataUrl)) {
    throw new Error("Profilová fotka musí být JPG, PNG nebo WEBP.");
  }

  const matches = String(dataUrl).match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);

  if (!matches) {
    throw new Error("Nepodařilo se přečíst data obrázku.");
  }

  const extension = matches[1].toLowerCase() === "jpeg" ? "jpg" : matches[1].toLowerCase();
  const buffer = Buffer.from(matches[2], "base64");

  assertBufferMatchesMimeType(buffer, `image/${extension === "jpg" ? "jpeg" : extension}`);

  if (buffer.length > 3 * 1024 * 1024) {
    throw new Error("Profilová fotka může mít maximálně 3 MB.");
  }

  const uploadDir = path.join(__dirname, "..", "..", "public", "uploads", "profile-photos");
  await fs.mkdir(uploadDir, { recursive: true });

  const fileName = `${Date.now()}-${crypto.randomUUID()}.${extension}`;
  const absolutePath = path.join(uploadDir, fileName);
  await fs.writeFile(absolutePath, buffer);

  return `/uploads/profile-photos/${fileName}`;
}

async function saveVerificationDocumentFromDataUrl(dataUrl) {
  if (!isValidVerificationFileDataUrl(dataUrl)) {
    throw new Error("Doklad musí být PDF, JPG, PNG nebo WEBP.");
  }

  const matches = String(dataUrl).match(/^data:(image\/(png|jpeg|jpg|webp)|application\/pdf);base64,(.+)$/i);

  if (!matches) {
    throw new Error("Nepodařilo se přečíst data ověřovacího dokumentu.");
  }

  const mimeType = matches[1].toLowerCase();
  const extensionMap = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/webp": "webp",
    "application/pdf": "pdf"
  };
  const extension = extensionMap[mimeType];
  const buffer = Buffer.from(matches[3], "base64");

  if (!extension) {
    throw new Error("Nepodporovaný typ dokumentu.");
  }

  assertBufferMatchesMimeType(buffer, mimeType);

  if (buffer.length > 5 * 1024 * 1024) {
    throw new Error("Doklad může mít maximálně 5 MB.");
  }

  const uploadDir = path.join(__dirname, "..", "..", "public", "uploads", "provider-verification");
  await fs.mkdir(uploadDir, { recursive: true });

  const fileName = `${Date.now()}-${crypto.randomUUID()}.${extension}`;
  const absolutePath = path.join(uploadDir, fileName);
  await fs.writeFile(absolutePath, buffer);

  return `/uploads/provider-verification/${fileName}`;
}

async function saveVerificationIntroVideoFromDataUrl(dataUrl) {
  if (!isValidVerificationVideoDataUrl(dataUrl)) {
    throw new Error("Představovací video musí být MP4, WEBM nebo MOV.");
  }

  const matches = String(dataUrl).match(/^data:(video\/(mp4|webm|quicktime));base64,(.+)$/i);

  if (!matches) {
    throw new Error("Nepodařilo se přečíst data představovacího videa.");
  }

  const mimeType = matches[1].toLowerCase();
  const extensionMap = {
    "video/mp4": "mp4",
    "video/webm": "webm",
    "video/quicktime": "mov"
  };
  const extension = extensionMap[mimeType];
  const buffer = Buffer.from(matches[3], "base64");

  if (!extension) {
    throw new Error("Nepodporovaný typ představovacího videa.");
  }

  assertBufferMatchesMimeType(buffer, mimeType);

  if (buffer.length > 25 * 1024 * 1024) {
    throw new Error("Představovací video může mít maximálně 25 MB.");
  }

  const uploadDir = path.join(__dirname, "..", "..", "public", "uploads", "provider-verification");
  await fs.mkdir(uploadDir, { recursive: true });

  const fileName = `${Date.now()}-${crypto.randomUUID()}.${extension}`;
  const absolutePath = path.join(uploadDir, fileName);
  await fs.writeFile(absolutePath, buffer);

  return {
    url: `/uploads/provider-verification/${fileName}`,
    mimeType
  };
}

async function saveOfferMediaFromDataUrl(dataUrl) {
  if (!isValidOfferMediaDataUrl(dataUrl)) {
    throw new Error("Média nabídky musí být JPG, PNG, WEBP, MP4, WEBM nebo MOV.");
  }

  const matches = String(dataUrl).match(/^data:(image\/(png|jpeg|jpg|webp)|video\/(mp4|webm|quicktime));base64,(.+)$/i);

  if (!matches) {
    throw new Error("Nepodařilo se přečíst data média nabídky.");
  }

  const mimeType = matches[1].toLowerCase();
  const extensionMap = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/webp": "webp",
    "video/mp4": "mp4",
    "video/webm": "webm",
    "video/quicktime": "mov"
  };
  const extension = extensionMap[mimeType];
  const mediaType = mimeType.startsWith("video/") ? "video" : "image";
  const buffer = Buffer.from(matches[4], "base64");

  if (!extension) {
    throw new Error("Nepodporovaný typ média nabídky.");
  }

  assertBufferMatchesMimeType(buffer, mimeType);

  if (mediaType === "image" && buffer.length > 5 * 1024 * 1024) {
    throw new Error("Obrázek nabídky může mít maximálně 5 MB.");
  }

  if (mediaType === "video" && buffer.length > 50 * 1024 * 1024) {
    throw new Error("Video nabídky může mít maximálně 50 MB.");
  }

  const uploadDir = path.join(__dirname, "..", "..", "public", "uploads", "offer-media");
  await fs.mkdir(uploadDir, { recursive: true });

  const fileName = `${Date.now()}-${crypto.randomUUID()}.${extension}`;
  const absolutePath = path.join(uploadDir, fileName);
  await fs.writeFile(absolutePath, buffer);

  return {
    url: `/uploads/offer-media/${fileName}`,
    mediaType,
    mimeType
  };
}

async function saveConversationImageFromDataUrl(dataUrl) {
  if (!isValidChatImageDataUrl(dataUrl)) {
    throw new Error("Fotka ve zprávě musí být JPG, PNG nebo WEBP.");
  }

  const matches = String(dataUrl).match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);

  if (!matches) {
    throw new Error("Nepodařilo se přečíst data obrázku zprávy.");
  }

  const extension = matches[1].toLowerCase() === "jpeg" ? "jpg" : matches[1].toLowerCase();
  const mimeType = `image/${extension === "jpg" ? "jpeg" : extension}`;
  const buffer = Buffer.from(matches[2], "base64");

  assertBufferMatchesMimeType(buffer, mimeType);

  if (buffer.length > 5 * 1024 * 1024) {
    throw new Error("Fotka ve zprávě může mít maximálně 5 MB.");
  }

  const uploadDir = path.join(__dirname, "..", "..", "public", "uploads", "conversation-media");
  await fs.mkdir(uploadDir, { recursive: true });

  const fileName = `${Date.now()}-${crypto.randomUUID()}.${extension}`;
  const absolutePath = path.join(uploadDir, fileName);
  await fs.writeFile(absolutePath, buffer);

  return {
    url: `/uploads/conversation-media/${fileName}`,
    mimeType
  };
}

module.exports = {
  assertBufferMatchesMimeType,
  saveConversationImageFromDataUrl,
  saveOfferMediaFromDataUrl,
  saveProfilePhotoFromDataUrl,
  saveVerificationDocumentFromDataUrl,
  saveVerificationIntroVideoFromDataUrl
};
