const test = require("node:test");
const assert = require("node:assert/strict");

test("booking conflict concept uses exact normalized datetime slots", () => {
  const requestedAt = new Date("2026-05-01T10:00:00Z").toISOString();
  const sameSlot = new Date("2026-05-01T10:00:00Z").toISOString();
  const otherSlot = new Date("2026-05-01T11:00:00Z").toISOString();

  assert.equal(requestedAt === sameSlot, true);
  assert.equal(requestedAt === otherSlot, false);
});
