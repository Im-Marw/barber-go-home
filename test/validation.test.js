const test = require("node:test");
const assert = require("node:assert/strict");
const {
  isValidEmail,
  isValidIco,
  isValidImageDataUrl,
  isValidLatitude,
  isValidLongitude,
  isValidPhone,
  isValidUploadedPhotoPath,
  isValidVerificationFileDataUrl,
  isValidVerificationVideoDataUrl,
  validatePassword
} = require("../src/utils/validation");
const { isAdminEmail } = require("../src/utils/admin");

test("validates password minimum length", () => {
  assert.equal(validatePassword("Weak12"), "Heslo musí mít alespoň 8 znaků.");
  assert.equal(validatePassword("12345678"), null);
  assert.equal(validatePassword("abcdefgh"), null);
});

test("validates emails and phone numbers", () => {
  assert.equal(isValidEmail("test@example.com"), true);
  assert.equal(isValidEmail("bad-email"), false);
  assert.equal(isValidPhone("+420 777 123 456"), true);
  assert.equal(isValidPhone("abc"), false);
});

test("validates coordinates and image data urls", () => {
  assert.equal(isValidLatitude(50.0755), true);
  assert.equal(isValidLatitude(120), false);
  assert.equal(isValidLongitude(14.4378), true);
  assert.equal(isValidLongitude(220), false);
  assert.equal(isValidImageDataUrl("data:image/png;base64,AAAA"), true);
  assert.equal(isValidImageDataUrl("data:text/plain;base64,AAAA"), false);
});

test("validates ICO and verification documents", () => {
  assert.equal(isValidIco("12345678"), true);
  assert.equal(isValidIco("1234"), false);
  assert.equal(isValidVerificationFileDataUrl("data:application/pdf;base64,AAAA"), true);
  assert.equal(isValidVerificationFileDataUrl("data:image/jpeg;base64,AAAA"), true);
  assert.equal(isValidVerificationFileDataUrl("data:text/plain;base64,AAAA"), false);
  assert.equal(isValidVerificationVideoDataUrl("data:video/mp4;base64,AAAA"), true);
  assert.equal(isValidVerificationVideoDataUrl("data:video/quicktime;base64,AAAA"), true);
  assert.equal(isValidVerificationVideoDataUrl("data:image/png;base64,AAAA"), false);
});

test("detects admin emails from ADMIN_EMAILS env", () => {
  process.env.ADMIN_EMAILS = "admin@example.com,owner@example.com";

  assert.equal(isAdminEmail("admin@example.com"), true);
  assert.equal(isAdminEmail("owner@example.com"), true);
  assert.equal(isAdminEmail("user@example.com"), false);
});

test("isValidUploadedPhotoPath accepts only uploaded profile photo paths", () => {
  assert.equal(isValidUploadedPhotoPath(""), true);
  assert.equal(isValidUploadedPhotoPath("/uploads/profile-photos/1700000000-abc.jpg"), true);

  assert.equal(isValidUploadedPhotoPath("http://evil.tld/pixel.png"), false);
  assert.equal(isValidUploadedPhotoPath("//evil.tld/pixel.png"), false);
  assert.equal(isValidUploadedPhotoPath("javascript:alert(1)"), false);
  assert.equal(isValidUploadedPhotoPath("data:image/png;base64,AAAA"), false);
  assert.equal(isValidUploadedPhotoPath("/uploads/profile-photos/../../etc/passwd"), false);
  assert.equal(isValidUploadedPhotoPath("/uploads/offer-media/x.png"), false);
});
