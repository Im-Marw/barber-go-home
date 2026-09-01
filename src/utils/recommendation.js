function calculateOfferRecommendationScore(offer, filters = {}) {
  const totalCuts = Number(offer.total_cuts || 0);
  const activeBookings = Number(offer.active_bookings || 0);
  const rating = Number(offer.average_rating || 0);
  const reviewCount = Number(offer.review_count || 0);
  const views = Number(offer.total_views || 0);
  const conversionRate = views > 0
    ? ((totalCuts + activeBookings) / views) * 100
    : 0;
  const ageDays = offer.created_at
    ? Math.max(0, Math.floor((Date.now() - new Date(offer.created_at).getTime()) / (24 * 60 * 60 * 1000)))
    : 999;
  const freshnessBoost = ageDays <= 7
    ? 16
    : ageDays <= 21
      ? 10
      : ageDays <= 45
        ? 4
        : 0;
  const availableSoonBoost = offer.available_at
    ? (() => {
        const hoursUntilAvailable = (new Date(offer.available_at).getTime() - Date.now()) / (60 * 60 * 1000);

        if (!Number.isFinite(hoursUntilAvailable) || hoursUntilAvailable < 0) {
          return 0;
        }

        if (hoursUntilAvailable <= 72) {
          return 14;
        }

        if (hoursUntilAvailable <= 168) {
          return 8;
        }

        return 3;
      })()
    : 0;
  const profileCompleteness = [
    Boolean(offer.profile_photo_url),
    Boolean(offer.provider_city || offer.city),
    Boolean(offer.bio),
    Boolean(offer.service_area || offer.travel_km),
    Boolean(offer.price_details),
    Boolean(offer.service_category),
    Boolean(offer.duration_minutes)
  ].filter(Boolean).length;
  const cityMatchBoost = filters.userCity
    && String(offer.provider_city || offer.city || "").trim().toLowerCase() === String(filters.userCity || "").trim().toLowerCase()
      ? 35
      : 0;
  const distanceBoost = Number.isFinite(Number(offer.distance_km))
    ? Math.max(0, 40 - Number(offer.distance_km))
    : 0;
  const verificationBoost = offer.verification_status === "approved" ? 18 : 0;

  return Number((
    totalCuts * 0.12 +
    activeBookings * 3.5 +
    rating * 18 +
    reviewCount * 0.9 +
    views * 0.03 +
    conversionRate * 2.4 +
    profileCompleteness * 6 +
    cityMatchBoost +
    distanceBoost +
    freshnessBoost +
    availableSoonBoost +
    verificationBoost +
    (offer.is_king ? 20 : 0)
  ).toFixed(2));
}

module.exports = {
  calculateOfferRecommendationScore
};
