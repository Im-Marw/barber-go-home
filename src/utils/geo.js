const { normalizeOptionalNumber } = require("./validation");

const routingTimeoutMs = 4500;
const maxRoutingDestinations = 25;

function isRoutingEnabled() {
  if (String(process.env.OSRM_ENABLED || "").trim().toLowerCase() === "false") {
    return false;
  }

  return process.env.NODE_ENV !== "test";
}

function haversineDistance(lat1, lon1, lat2, lon2) {
  if ([lat1, lon1, lat2, lon2].some((value) => value === null || value === undefined)) {
    return null;
  }

  const toRad = (degrees) => (degrees * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  return 2 * earthRadiusKm * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function enrichOffersWithPreciseDistance(offers, origin) {
  const userLat = normalizeOptionalNumber(origin?.latitude);
  const userLon = normalizeOptionalNumber(origin?.longitude);

  if (userLat === null || userLon === null || !offers.length) {
    return offers.map((offer) => ({
      ...offer,
      distance_km: null,
      distance_source: null
    }));
  }

  const destinations = offers.map((offer) => {
    const lat = normalizeOptionalNumber(offer.provider_latitude ?? offer.latitude);
    const lon = normalizeOptionalNumber(offer.provider_longitude ?? offer.longitude);
    return { lat, lon };
  });

  const hasMissingCoordinates = destinations.some((destination) => destination.lat === null || destination.lon === null);
  const skipRouting = !isRoutingEnabled() || destinations.length > maxRoutingDestinations;

  if (hasMissingCoordinates || skipRouting) {
    return offers.map((offer) => {
      const lat = normalizeOptionalNumber(offer.provider_latitude ?? offer.latitude);
      const lon = normalizeOptionalNumber(offer.provider_longitude ?? offer.longitude);
      const distanceKm = haversineDistance(userLat, userLon, lat, lon);

      return {
        ...offer,
        distance_km: distanceKm !== null ? Number(distanceKm.toFixed(1)) : null,
        distance_source: distanceKm !== null ? "haversine" : null
      };
    });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), routingTimeoutMs);

  try {
    const coordinates = [
      `${userLon},${userLat}`,
      ...destinations.map((destination) => `${destination.lon},${destination.lat}`)
    ].join(";");

    const baseUrl = process.env.OSRM_BASE_URL || "https://router.project-osrm.org";
    const response = await fetch(
      `${baseUrl}/table/v1/driving/${coordinates}?annotations=distance&sources=0`,
      { signal: controller.signal }
    );

    if (!response.ok) {
      throw new Error("OSRM request failed.");
    }

    const data = await response.json();
    const distances = data?.distances?.[0];

    if (!Array.isArray(distances)) {
      throw new Error("OSRM response missing distances.");
    }

    return offers.map((offer, index) => {
      const meters = distances[index + 1];
      const distanceKm = Number.isFinite(meters) ? Number((meters / 1000).toFixed(1)) : null;

      return {
        ...offer,
        distance_km: distanceKm,
        distance_source: distanceKm !== null ? "route" : null
      };
    });
  } catch (error) {
    return offers.map((offer) => {
      const lat = normalizeOptionalNumber(offer.provider_latitude ?? offer.latitude);
      const lon = normalizeOptionalNumber(offer.provider_longitude ?? offer.longitude);
      const distanceKm = haversineDistance(userLat, userLon, lat, lon);

      return {
        ...offer,
        distance_km: distanceKm !== null ? Number(distanceKm.toFixed(1)) : null,
        distance_source: distanceKm !== null ? "haversine" : null
      };
    });
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = {
  enrichOffersWithPreciseDistance,
  isRoutingEnabled,
  haversineDistance,
  normalizeNumber: normalizeOptionalNumber
};
