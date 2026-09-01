const test = require("node:test");
const assert = require("node:assert/strict");
const {
  buildOfferFilters,
  buildRequestFilters,
  getBarberTier,
  getBarberTierLabel
} = require("../src/models/marketModel");

test("buildOfferFilters creates SQL fragments for advanced search", () => {
  const built = buildOfferFilters({
    query: "masaz",
    city: "Praha",
    minPrice: 500,
    maxPrice: 1500,
    minRating: 4,
    clientType: "female",
    availableDate: "2026-05-01T10:00"
  });

  assert.equal(built.where.length, 7);
  assert.equal(built.values[0], "%masaz%");
  assert.equal(built.values[1], "Praha");
  assert.equal(built.values[2], 500);
  assert.equal(built.values[3], 1500);
  assert.equal(built.values[4], 4);
  assert.equal(built.values[5], "female");
});

test("buildRequestFilters creates text filter only when query exists", () => {
  const empty = buildRequestFilters({});
  const filled = buildRequestFilters({ query: "web" });

  assert.equal(empty.where.length, 0);
  assert.equal(filled.where.length, 1);
  assert.equal(filled.values[0], "%web%");
});

test("getBarberTier resolves barber experience levels from cut count", () => {
  assert.equal(getBarberTier(0), "barber");
  assert.equal(getBarberTier(99), "barber");
  assert.equal(getBarberTier(100), "senior");
  assert.equal(getBarberTier(499), "senior");
  assert.equal(getBarberTier(500), "master");
  assert.equal(getBarberTier(1500), "master");
});

test("getBarberTierLabel returns KING when provider is top ranked", () => {
  assert.equal(getBarberTierLabel(25, false), "Barber");
  assert.equal(getBarberTierLabel(150, false), "Senior Barber");
  assert.equal(getBarberTierLabel(900, false), "Master Barber");
  assert.equal(getBarberTierLabel(900, true), "KING");
});
