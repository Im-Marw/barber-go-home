function isEmailVerificationRequired() {
  return String(process.env.EMAIL_VERIFICATION_REQUIRED || "").toLowerCase() === "true";
}

module.exports = {
  isEmailVerificationRequired
};
