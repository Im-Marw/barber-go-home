const test = require("node:test");
const assert = require("node:assert/strict");

const { calculateOfferRecommendationScore } = require("../src/utils/recommendation");

test("calculateOfferRecommendationScore prefers richer, more active and closer offers", () => {
  const basic = calculateOfferRecommendationScore({
    total_cuts: 20,
    active_bookings: 0,
    average_rating: 4.2,
    review_count: 5,
    total_views: 50,
    provider_city: "Praha",
    created_at: "2025-01-01T10:00:00.000Z"
  }, { userCity: "Praha" });

  const stronger = calculateOfferRecommendationScore({
    total_cuts: 200,
    active_bookings: 8,
    average_rating: 4.9,
    review_count: 60,
    total_views: 600,
    profile_photo_url: "/x.png",
    provider_city: "Praha",
    bio: "Senior barber",
    service_area: "Praha",
    price_details: "Střih 700 Kč",
    service_category: "combo",
    duration_minutes: 60,
    available_at: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
    verification_status: "approved",
    created_at: new Date().toISOString(),
    distance_km: 2.3,
    is_king: true
  }, { userCity: "Praha" });

  assert.equal(stronger > basic, true);
});
