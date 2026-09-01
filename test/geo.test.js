const test = require("node:test");
const assert = require("node:assert/strict");
const { enrichOffersWithPreciseDistance, haversineDistance, isRoutingEnabled, normalizeNumber } = require("../src/utils/geo");
const { isGeocodingEnabled } = require("../src/utils/geocoding");
const { searchPublicOffers } = require("../src/models/marketModel");

test("normalizes numbers safely", () => {
  assert.equal(normalizeNumber("12.5"), 12.5);
  assert.equal(normalizeNumber(""), null);
  assert.equal(normalizeNumber("abc"), null);
});

test("computes haversine distance", () => {
  const distance = haversineDistance(50.0755, 14.4378, 49.1951, 16.6068);
  assert.equal(distance > 180 && distance < 190, true);
});

test("disables server geocoding in test environment", () => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "test";
  assert.equal(isGeocodingEnabled(), false);
  process.env.NODE_ENV = previous;
});

test("searchPublicOffers export stays available for distance filtering flow", () => {
  assert.equal(typeof searchPublicOffers, "function");
});

test("skips OSRM routing in test environment and falls back to haversine", async () => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "test";

  assert.equal(isRoutingEnabled(), false);

  const originalFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = async () => {
    fetchCalled = true;
    throw new Error("OSRM se v testech volat nesmí.");
  };

  try {
    const enriched = await enrichOffersWithPreciseDistance(
      [{ provider_latitude: 49.1951, provider_longitude: 16.6068 }],
      { latitude: 50.0755, longitude: 14.4378 }
    );

    assert.equal(fetchCalled, false);
    assert.equal(enriched[0].distance_source, "haversine");
    assert.equal(enriched[0].distance_km > 180 && enriched[0].distance_km < 190, true);
  } finally {
    globalThis.fetch = originalFetch;
    process.env.NODE_ENV = previous;
  }
});
