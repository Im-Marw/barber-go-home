const test = require("node:test");
const assert = require("node:assert/strict");

const {
  assertBufferMatchesMimeType,
  saveProfilePhotoFromDataUrl
} = require("../src/utils/uploads");

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.from([0x1a, 0, 0, 0]), Buffer.from("WEBP")]);
const PDF = Buffer.from("%PDF-1.7\n");
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from("ftypisom")]);
const WEBM = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x00, 0x00, 0x00]);
const HTML = Buffer.from("<html><script>alert(1)</script></html>");

test("assertBufferMatchesMimeType accepts real file signatures", () => {
  assert.doesNotThrow(() => assertBufferMatchesMimeType(PNG, "image/png"));
  assert.doesNotThrow(() => assertBufferMatchesMimeType(JPEG, "image/jpeg"));
  assert.doesNotThrow(() => assertBufferMatchesMimeType(WEBP, "image/webp"));
  assert.doesNotThrow(() => assertBufferMatchesMimeType(PDF, "application/pdf"));
  assert.doesNotThrow(() => assertBufferMatchesMimeType(MP4, "video/mp4"));
  assert.doesNotThrow(() => assertBufferMatchesMimeType(MP4, "video/quicktime"));
  assert.doesNotThrow(() => assertBufferMatchesMimeType(WEBM, "video/webm"));
});

test("assertBufferMatchesMimeType rejects content that lies about its type", () => {
  assert.throws(
    () => assertBufferMatchesMimeType(HTML, "image/png"),
    /Obsah souboru neodpovídá deklarovanému typu\./
  );
  // Správná signatura, ale nesprávný kontejner.
  assert.throws(() => assertBufferMatchesMimeType(PNG, "image/jpeg"), /neodpovídá/);
  assert.throws(() => assertBufferMatchesMimeType(JPEG, "image/webp"), /neodpovídá/);
  assert.throws(() => assertBufferMatchesMimeType(PDF, "video/mp4"), /neodpovídá/);
  assert.throws(() => assertBufferMatchesMimeType(PNG, "image/gif"), /Nepodporovaný typ souboru\./);
});

test("assertBufferMatchesMimeType rejects a buffer too short to identify", () => {
  assert.throws(() => assertBufferMatchesMimeType(Buffer.from([0x89]), "image/png"), /neodpovídá/);
  assert.throws(() => assertBufferMatchesMimeType(Buffer.alloc(0), "image/jpeg"), /neodpovídá/);
});

test("saveProfilePhotoFromDataUrl refuses a fake PNG before writing to disk", async () => {
  const dataUrl = `data:image/png;base64,${HTML.toString("base64")}`;

  await assert.rejects(
    () => saveProfilePhotoFromDataUrl(dataUrl),
    /Obsah souboru neodpovídá deklarovanému typu\./
  );
});

test("saveProfilePhotoFromDataUrl still accepts a real PNG", async () => {
  const fs = require("node:fs/promises");
  const path = require("node:path");
  const dataUrl = `data:image/png;base64,${PNG.toString("base64")}`;

  const url = await saveProfilePhotoFromDataUrl(dataUrl);
  assert.match(url, /^\/uploads\/profile-photos\/.+\.png$/);

  // Uklidíme po sobě, ať v public/uploads nezůstávají testovací soubory.
  await fs.unlink(path.join(__dirname, "..", "public", url));
});
