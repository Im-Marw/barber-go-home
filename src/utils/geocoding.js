const { normalizeOptionalNumber } = require("./validation");

function isGeocodingEnabled() {
  if (String(process.env.GEOCODING_ENABLED || "").trim().toLowerCase() === "false") {
    return false;
  }

  return process.env.NODE_ENV !== "test";
}

async function geocodeCityCoordinates(city) {
  const normalizedCity = String(city || "").trim();

  if (!normalizedCity || !isGeocodingEnabled()) {
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);
  const params = new URLSearchParams({
    q: normalizedCity,
    format: "jsonv2",
    limit: "1",
    addressdetails: "1",
    "accept-language": "cs",
    countrycodes: "cz"
  });

  try {
    const response = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      headers: {
        Accept: "application/json",
        "User-Agent": "BarberGoHome/1.0 geocoding"
      },
      signal: controller.signal
    });

    if (!response.ok) {
      return null;
    }

    const data = await response.json();
    const item = Array.isArray(data) ? data[0] : null;
    const latitude = normalizeOptionalNumber(item?.lat);
    const longitude = normalizeOptionalNumber(item?.lon);

    if (latitude === null || longitude === null) {
      return null;
    }

    return {
      latitude,
      longitude,
      displayName: String(item?.display_name || "").trim()
    };
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = {
  geocodeCityCoordinates,
  isGeocodingEnabled
};
