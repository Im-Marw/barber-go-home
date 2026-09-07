const { pool } = require("../db");
const { isEmailVerificationRequired } = require("../utils/emailVerification");
const { buildBookingSlots } = require("../utils/bookingSchedule");
const { enrichOffersWithPreciseDistance } = require("../utils/geo");
const { calculateOfferRecommendationScore } = require("../utils/recommendation");
const { normalizeOptionalNumber } = require("../utils/validation");
const { buildPublicProviderVisibilityClause } = require("./userModel");

const MARKET_REQUEST_TTL_DAYS = Math.min(
  Math.max(Number.parseInt(process.env.MARKET_REQUEST_TTL_DAYS || "14", 10) || 14, 1),
  90
);

function getActiveOfferClause(alias = "offers") {
  return `(${alias}.available_at IS NULL OR ${alias}.available_at >= CURRENT_TIMESTAMP)`;
}

function getActiveRequestClause(alias = "requests") {
  return `(${alias}.expires_at IS NULL OR ${alias}.expires_at >= CURRENT_TIMESTAMP)`;
}

function normalizeSearchQuery(query) {
  return String(query || "").trim().replace(/\s+/g, " ");
}

function getBarberTier(totalCuts) {
  const normalizedCuts = Number(totalCuts || 0);

  if (normalizedCuts >= 500) {
    return "master";
  }

  if (normalizedCuts >= 100) {
    return "senior";
  }

  return "barber";
}

function getBarberTierLabel(totalCuts, isKing = false) {
  if (isKing) {
    return "KING";
  }

  const tier = getBarberTier(totalCuts);

  if (tier === "master") {
    return "Master Barber";
  }

  if (tier === "senior") {
    return "Senior Barber";
  }

  return "Barber";
}

function enrichOfferWithBarberRanking(offer) {
  const totalCuts = Number(offer.total_cuts || 0);
  const isKing = Boolean(offer.is_king);

  return {
    ...offer,
    total_cuts: totalCuts,
    is_king: isKing,
    barber_tier: getBarberTier(totalCuts),
    barber_tier_label: getBarberTierLabel(totalCuts, isKing)
  };
}

// Přijímá jen "YYYY-MM-DD" nebo plný datum-čas. Cokoli jiného vrací null, aby se
// do dotazu nedostal řetězec, na kterém Postgres spadne.
function parseFilterDate(value) {
  const raw = String(value ?? "").trim();

  if (!raw || !/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?/.test(raw)) {
    return null;
  }

  const parsed = new Date(raw);

  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function buildOfferFilters(filters = {}, startIndex = 1) {
  const where = [];
  const values = [];
  let index = startIndex;

  if (filters.query) {
    where.push(
      `(
        unaccent(LOWER(COALESCE(offers.title, ''))) LIKE unaccent(LOWER($${index}))
        OR unaccent(LOWER(COALESCE(offers.description, ''))) LIKE unaccent(LOWER($${index}))
        OR unaccent(LOWER(COALESCE(users.name, ''))) LIKE unaccent(LOWER($${index}))
        OR unaccent(LOWER(COALESCE(provider_profiles.city, offers.city, ''))) LIKE unaccent(LOWER($${index}))
      )`
    );
    values.push(`%${String(filters.query).trim()}%`);
    index += 1;
  }

  if (filters.city) {
    where.push(`unaccent(LOWER(COALESCE(provider_profiles.city, offers.city, ''))) = unaccent(LOWER($${index}))`);
    values.push(String(filters.city).trim());
    index += 1;
  }

  if (filters.minPrice) {
    where.push(`offers.numeric_price IS NOT NULL AND offers.numeric_price >= $${index}`);
    values.push(Number(filters.minPrice));
    index += 1;
  }

  if (filters.maxPrice) {
    where.push(`offers.numeric_price IS NOT NULL AND offers.numeric_price <= $${index}`);
    values.push(Number(filters.maxPrice));
    index += 1;
  }

  if (filters.minRating) {
    where.push(`COALESCE(provider_profiles.average_rating, 0) >= $${index}`);
    values.push(Number(filters.minRating));
    index += 1;
  }

  if (filters.clientType && filters.clientType !== "all") {
    where.push(`(offers.client_type = 'both' OR offers.client_type = $${index})`);
    values.push(filters.clientType);
    index += 1;
  }

  // Hodnota chodí přímo z query stringu. Nesmyslný vstup dřív shodil celý výpis
  // marketplace, protože chybu vyhodila až databáze — proto se filtruje tady
  // a neplatné datum se prostě ignoruje.
  const availableFrom = parseFilterDate(filters.availableDate);

  if (availableFrom) {
    where.push(`offers.available_at IS NOT NULL AND offers.available_at >= $${index}`);
    values.push(availableFrom.toISOString());
    index += 1;
  }

  return { where, values, nextIndex: index };
}

function buildRequestFilters(filters = {}, startIndex = 1) {
  const where = [];
  const values = [];
  let index = startIndex;

  if (filters.query) {
    where.push(
      `(
        unaccent(LOWER(COALESCE(requests.title, ''))) LIKE unaccent(LOWER($${index}))
        OR unaccent(LOWER(COALESCE(requests.description, ''))) LIKE unaccent(LOWER($${index}))
        OR unaccent(LOWER(COALESCE(users.name, ''))) LIKE unaccent(LOWER($${index}))
      )`
    );
    values.push(`%${String(filters.query).trim()}%`);
    index += 1;
  }

  return { where, values, nextIndex: index };
}

async function createRequest({ userId, title, description, budget }) {
  const result = await pool.query(
    `
      INSERT INTO requests (user_id, title, description, budget, expires_at)
      VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP + INTERVAL '${MARKET_REQUEST_TTL_DAYS} days')
      RETURNING id, user_id, title, description, budget, expires_at, created_at
    `,
    [userId, title, description, budget || null]
  );

  return result.rows[0];
}

async function updateRequest({ requestId, userId, title, description, budget }) {
  const result = await pool.query(
    `
      UPDATE requests
      SET title = $1,
          description = $2,
          budget = $3,
          expires_at = CURRENT_TIMESTAMP + INTERVAL '${MARKET_REQUEST_TTL_DAYS} days'
      WHERE id = $4 AND user_id = $5
      RETURNING id, user_id, title, description, budget, expires_at, created_at
    `,
    [title, description, budget || null, requestId, userId]
  );

  return result.rows[0] || null;
}

async function createRequestResponse({ requestId, offerId, providerUserId, message }) {
  const result = await pool.query(
    `
      INSERT INTO request_responses (request_id, offer_id, provider_user_id, message)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `,
    [requestId, offerId, providerUserId, message || null]
  );

  return result.rows[0];
}

async function createOffer({
  userId,
  title,
  description,
  price,
  numericPrice,
  serviceCategory,
  durationMinutes,
  priceDetails,
  clientType,
  availableAt,
  city,
  latitude,
  longitude
}) {
  const result = await pool.query(
    `
      INSERT INTO offers (
        user_id, title, description, price, numeric_price, service_category, duration_minutes, price_details, client_type, available_at, city, latitude, longitude
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING id, user_id, title, description, price, numeric_price, service_category, duration_minutes, price_details, client_type, available_at, city, latitude, longitude, created_at
    `,
    [
      userId,
      title,
      description,
      price || null,
      numericPrice ?? null,
      serviceCategory || null,
      durationMinutes ?? null,
      priceDetails || null,
      clientType || "both",
      availableAt || null,
      city || null,
      latitude ?? null,
      longitude ?? null
    ]
  );

  return result.rows[0];
}

async function updateOffer({
  offerId,
  userId,
  title,
  description,
  price,
  numericPrice,
  serviceCategory,
  durationMinutes,
  priceDetails,
  clientType,
  availableAt,
  city,
  latitude,
  longitude
}) {
  const result = await pool.query(
    `
      UPDATE offers
      SET title = $1,
          description = $2,
          price = $3,
          numeric_price = $4,
          service_category = $5,
          duration_minutes = $6,
          price_details = $7,
          client_type = $8,
          available_at = $9,
          city = $10,
          latitude = $11,
          longitude = $12
      WHERE id = $13 AND user_id = $14
      RETURNING id, user_id, title, description, price, numeric_price, service_category, duration_minutes, price_details, client_type, available_at, city, latitude, longitude, created_at
    `,
    [
      title,
      description,
      price || null,
      numericPrice ?? null,
      serviceCategory || null,
      durationMinutes ?? null,
      priceDetails || null,
      clientType || "both",
      availableAt || null,
      city || null,
      latitude ?? null,
      longitude ?? null,
      offerId,
      userId
    ]
  );

  return result.rows[0] || null;
}

async function listOfferMediaByOfferIds(offerIds = []) {
  const safeOfferIds = [...new Set((offerIds || []).map(Number).filter(Number.isInteger))];

  if (!safeOfferIds.length) {
    return new Map();
  }

  const result = await pool.query(
    `
      SELECT id, offer_id, media_type, file_url, mime_type, sort_order, created_at
      FROM offer_media
      WHERE offer_id = ANY($1::int[])
      ORDER BY offer_id ASC, sort_order ASC, id ASC
    `,
    [safeOfferIds]
  );

  const grouped = new Map();

  result.rows.forEach((row) => {
    const mediaItem = {
      id: row.id,
      offer_id: row.offer_id,
      media_type: row.media_type,
      file_url: row.file_url,
      mime_type: row.mime_type,
      sort_order: row.sort_order,
      created_at: row.created_at
    };

    if (!grouped.has(row.offer_id)) {
      grouped.set(row.offer_id, []);
    }

    grouped.get(row.offer_id).push(mediaItem);
  });

  return grouped;
}

function attachOfferMedia(offers = [], mediaMap = new Map()) {
  return offers.map((offer) => {
    const media = mediaMap.get(Number(offer.id)) || [];
    const firstImage = media.find((item) => item.media_type === "image") || null;
    const firstVideo = media.find((item) => item.media_type === "video") || null;

    return {
      ...offer,
      media,
      image_url: firstImage?.file_url || null,
      video_url: firstVideo?.file_url || null
    };
  });
}

async function listProviderAvailability(userId) {
  const result = await pool.query(
    `
      SELECT id, user_id, weekday, start_time, end_time, created_at
      FROM provider_availability
      WHERE user_id = $1
      ORDER BY weekday ASC, start_time ASC, id ASC
    `,
    [userId]
  );

  return result.rows;
}

async function replaceProviderAvailability({ userId, items = [] }) {
  const safeUserId = Number(userId);

  if (!Number.isInteger(safeUserId)) {
    return [];
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query(`DELETE FROM provider_availability WHERE user_id = $1`, [safeUserId]);

    for (const item of items) {
      const weekday = Number(item.weekday);
      const startTime = String(item.start_time || item.startTime || "").trim();
      const endTime = String(item.end_time || item.endTime || "").trim();

      if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6 || !startTime || !endTime) {
        continue;
      }

      await client.query(
        `
          INSERT INTO provider_availability (user_id, weekday, start_time, end_time)
          VALUES ($1, $2, $3, $4)
        `,
        [safeUserId, weekday, startTime, endTime]
      );
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  return listProviderAvailability(safeUserId);
}

async function listProviderBlockedRanges(userId) {
  const result = await pool.query(
    `
      SELECT id, user_id, starts_at, ends_at, reason, created_at
      FROM provider_blocked_ranges
      WHERE user_id = $1
        AND ends_at >= CURRENT_TIMESTAMP
      ORDER BY starts_at ASC, id ASC
    `,
    [userId]
  );

  return result.rows;
}

async function replaceProviderBlockedRanges({ userId, items = [] }) {
  const safeUserId = Number(userId);

  if (!Number.isInteger(safeUserId)) {
    return [];
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query(`DELETE FROM provider_blocked_ranges WHERE user_id = $1`, [safeUserId]);

    for (const item of items) {
      const startsAt = String(item.starts_at || item.startsAt || "").trim();
      const endsAt = String(item.ends_at || item.endsAt || "").trim();
      const reason = String(item.reason || "").trim();

      if (!startsAt || !endsAt) {
        continue;
      }

      await client.query(
        `
          INSERT INTO provider_blocked_ranges (user_id, starts_at, ends_at, reason)
          VALUES ($1, $2, $3, $4)
        `,
        [safeUserId, startsAt, endsAt, reason || null]
      );
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  return listProviderBlockedRanges(safeUserId);
}

async function listFutureBookingsByProvider(providerUserId) {
  const result = await pool.query(
    `
      SELECT requested_at,
             requested_at + make_interval(mins => COALESCE(provider_profiles.slot_duration_minutes, 60)) AS ends_at
      FROM bookings
      LEFT JOIN provider_profiles ON provider_profiles.user_id = bookings.provider_user_id
      WHERE bookings.provider_user_id = $1
        AND bookings.status IN ('pending', 'confirmed')
        AND bookings.requested_at >= CURRENT_TIMESTAMP - INTERVAL '1 day'
      ORDER BY requested_at ASC
    `,
    [providerUserId]
  );

  return result.rows;
}

async function listOfferBookingSlots({ offerId, fromDate, days = 14, now = new Date() }) {
  const offer = await findOfferById(offerId);

  if (!offer) {
    return null;
  }

  const [availability, blockedRanges, existingBookings] = await Promise.all([
    listProviderAvailability(offer.user_id),
    listProviderBlockedRanges(offer.user_id),
    listFutureBookingsByProvider(offer.user_id)
  ]);

  const rangeStart = fromDate ? new Date(fromDate) : null;

  return {
    offerId: offer.id,
    providerUserId: offer.user_id,
    hasCustomAvailability: availability.length > 0,
    slotDurationMinutes: Number(offer.slot_duration_minutes || 60),
    bufferMinutes: Number(offer.buffer_minutes || 0),
    minimumNoticeHours: Number(offer.minimum_notice_hours || 0),
    slots: buildBookingSlots({
      availabilityWindows: availability,
      blockedRanges,
      existingBookings,
      slotDurationMinutes: Number(offer.slot_duration_minutes || 60),
      bufferMinutes: Number(offer.buffer_minutes || 0),
      minimumNoticeHours: Number(offer.minimum_notice_hours || 0),
      availableAt: offer.available_at || null,
      now: rangeStart && !Number.isNaN(rangeStart.getTime()) ? rangeStart : now,
      days
    })
  };
}

async function createBookingIssueReport({ bookingId, reporterUserId, details }) {
  const safeBookingId = Number(bookingId);
  const safeReporterUserId = Number(reporterUserId);
  const normalizedDetails = String(details || "").trim();

  if (!Number.isInteger(safeBookingId) || !Number.isInteger(safeReporterUserId) || !normalizedDetails) {
    return null;
  }

  const accessResult = await pool.query(
    `
      SELECT 1
      FROM bookings
      WHERE id = $1
        AND (provider_user_id = $2 OR client_user_id = $2)
      LIMIT 1
    `,
    [safeBookingId, safeReporterUserId]
  );

  if (!accessResult.rows[0]) {
    return null;
  }

  const result = await pool.query(
    `
      INSERT INTO booking_issue_reports (booking_id, reporter_user_id, details)
      VALUES ($1, $2, $3)
      RETURNING *
    `,
    [safeBookingId, safeReporterUserId, normalizedDetails]
  );

  return result.rows[0] || null;
}

async function getBookingNotificationContext(bookingId) {
  const result = await pool.query(
    `
      SELECT bookings.*,
             offers.title AS offer_title,
             offers.price AS offer_price,
             offers.duration_minutes,
             provider.name AS provider_name,
             provider.email AS provider_email,
             client.name AS client_name,
             client.email AS client_email
      FROM bookings
      JOIN offers ON offers.id = bookings.offer_id
      JOIN users AS provider ON provider.id = bookings.provider_user_id
      JOIN users AS client ON client.id = bookings.client_user_id
      WHERE bookings.id = $1
      LIMIT 1
    `,
    [bookingId]
  );

  return result.rows[0] || null;
}

async function listBookingsNeedingReminder() {
  const result = await pool.query(
    `
      SELECT bookings.id,
             bookings.offer_id,
             bookings.provider_user_id,
             bookings.client_user_id,
             bookings.requested_at,
             bookings.payment_status,
             bookings.provider_reminder_sent_at,
             bookings.client_reminder_sent_at,
             offers.title AS offer_title,
             offers.duration_minutes,
             provider.name AS provider_name,
             provider.email AS provider_email,
             client.name AS client_name,
             client.email AS client_email
      FROM bookings
      JOIN offers ON offers.id = bookings.offer_id
      JOIN users AS provider ON provider.id = bookings.provider_user_id
      JOIN users AS client ON client.id = bookings.client_user_id
      WHERE bookings.status = 'confirmed'
        AND bookings.requested_at BETWEEN CURRENT_TIMESTAMP AND CURRENT_TIMESTAMP + INTERVAL '24 hours'
        AND (bookings.provider_reminder_sent_at IS NULL OR bookings.client_reminder_sent_at IS NULL)
      ORDER BY bookings.requested_at ASC
    `
  );

  return result.rows;
}

async function markBookingReminderSent({ bookingId, target }) {
  const column = target === "provider" ? "provider_reminder_sent_at" : "client_reminder_sent_at";
  const result = await pool.query(
    `
      UPDATE bookings
      SET ${column} = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING id
    `,
    [bookingId]
  );

  return result.rows[0] || null;
}

async function listBookingsNeedingPaymentExpiration() {
  const result = await pool.query(
    `
      SELECT bookings.*,
             offers.title AS offer_title,
             offers.duration_minutes,
             provider.name AS provider_name,
             provider.email AS provider_email,
             client.name AS client_name,
             client.email AS client_email
      FROM bookings
      JOIN offers ON offers.id = bookings.offer_id
      JOIN users AS provider ON provider.id = bookings.provider_user_id
      JOIN users AS client ON client.id = bookings.client_user_id
      WHERE bookings.status = 'confirmed'
        AND bookings.payment_status = 'requires_payment'
        AND bookings.payment_expires_at IS NOT NULL
        AND bookings.payment_expires_at <= CURRENT_TIMESTAMP
      ORDER BY bookings.payment_expires_at ASC
    `
  );

  return result.rows;
}

async function cleanupExpiredMarketplaceItems() {
  const result = await pool.query(
    `
      WITH deleted_requests AS (
        DELETE FROM requests
        WHERE expires_at IS NOT NULL
          AND expires_at < CURRENT_TIMESTAMP
        RETURNING id
      ),
      deleted_offers AS (
        DELETE FROM offers
        WHERE available_at IS NOT NULL
          AND available_at < CURRENT_TIMESTAMP
          AND NOT EXISTS (
            SELECT 1
            FROM bookings
            WHERE bookings.offer_id = offers.id
          )
        RETURNING id
      )
      SELECT
        (SELECT COUNT(*)::int FROM deleted_requests) AS deleted_requests,
        (SELECT COUNT(*)::int FROM deleted_offers) AS deleted_offers
    `
  );

  return result.rows[0] || {
    deleted_requests: 0,
    deleted_offers: 0
  };
}

async function expireBookingPayment({ bookingId }) {
  const result = await pool.query(
    `
      UPDATE bookings
      SET status = 'cancelled',
          payment_status = 'failed'
      WHERE id = $1
        AND status = 'confirmed'
        AND payment_status = 'requires_payment'
      RETURNING *
    `,
    [bookingId]
  );

  return result.rows[0] || null;
}

async function clearBookingWalletApplication({
  bookingId,
  clientUserId
}) {
  const result = await pool.query(
    `
      UPDATE bookings
      SET wallet_applied_cents = 0
      WHERE id = $1
        AND client_user_id = $2
      RETURNING *
    `,
    [bookingId, clientUserId]
  );

  return result.rows[0] || null;
}

async function replaceOfferMedia({ offerId, userId, mediaItems = [] }) {
  const safeOfferId = Number(offerId);
  const safeUserId = Number(userId);

  if (!Number.isInteger(safeOfferId) || !Number.isInteger(safeUserId)) {
    return false;
  }

  const ownershipResult = await pool.query(
    `
      SELECT id
      FROM offers
      WHERE id = $1 AND user_id = $2
    `,
    [safeOfferId, safeUserId]
  );

  if (!ownershipResult.rows[0]) {
    return false;
  }

  await pool.query(`DELETE FROM offer_media WHERE offer_id = $1`, [safeOfferId]);

  for (let index = 0; index < mediaItems.length; index += 1) {
    const item = mediaItems[index];
    await pool.query(
      `
        INSERT INTO offer_media (offer_id, media_type, file_url, mime_type, sort_order)
        VALUES ($1, $2, $3, $4, $5)
      `,
      [safeOfferId, item.media_type, item.file_url, item.mime_type || null, index]
    );
  }

  return true;
}

async function hasCompletedBooking({ providerUserId, clientUserId, offerId }) {
  const result = await pool.query(
    `
      SELECT 1
      FROM bookings
      WHERE (provider_user_id = $1 AND client_user_id = $2)
        AND provider_completed_at IS NOT NULL
        AND client_completed_at IS NOT NULL
        AND (offer_id = $3 OR $3 IS NULL)
      LIMIT 1
    `,
    [providerUserId, clientUserId, offerId || null]
  );

  return result.rows.length > 0;
}

async function findCompletedBookingForReview({ bookingId, providerUserId, clientUserId }) {
  const safeBookingId = Number(bookingId);

  if (!Number.isInteger(safeBookingId)) {
    return null;
  }

  const result = await pool.query(
    `
      SELECT id, offer_id, provider_user_id, client_user_id
      FROM bookings
      WHERE id = $1
        AND provider_user_id = $2
        AND client_user_id = $3
        AND provider_completed_at IS NOT NULL
        AND client_completed_at IS NOT NULL
      LIMIT 1
    `,
    [safeBookingId, providerUserId, clientUserId]
  );

  return result.rows[0] || null;
}

async function createReview({ providerUserId, authorUserId, offerId, bookingId, rating, comment }) {
  const result = await pool.query(
    `
      INSERT INTO reviews (provider_user_id, author_user_id, offer_id, booking_id, rating, comment)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `,
    [providerUserId, authorUserId, offerId || null, bookingId || null, rating, comment]
  );

  await refreshProviderRating(providerUserId);
  return result.rows[0];
}

async function refreshProviderRating(providerUserId) {
  const aggregateResult = await pool.query(
    `
      SELECT COALESCE(AVG(rating), 0) AS average_rating, COUNT(*) AS review_count
      FROM reviews
      WHERE provider_user_id = $1
    `,
    [providerUserId]
  );

  const aggregate = aggregateResult.rows[0];

  await pool.query(
    `
      INSERT INTO provider_profiles (user_id, average_rating, review_count)
      VALUES ($1, $2, $3)
      ON CONFLICT (user_id)
      DO UPDATE SET
        average_rating = EXCLUDED.average_rating,
        review_count = EXCLUDED.review_count,
        updated_at = CURRENT_TIMESTAMP
    `,
    [providerUserId, aggregate.average_rating, aggregate.review_count]
  );
}

async function hasBookingConflict({ providerUserId, requestedAt, client = pool }) {
  // Délku obsazeného bloku počítáme stejným výrazem jako listFutureBookingsByProvider,
  // aby se kontrola konfliktu a nabízené sloty nemohly rozejít.
  const result = await client.query(
    `
      SELECT 1
      FROM bookings
      LEFT JOIN provider_profiles ON provider_profiles.user_id = bookings.provider_user_id
      WHERE bookings.provider_user_id = $1
        AND bookings.status IN ('pending', 'confirmed')
        AND bookings.requested_at
            < $2::timestamp + make_interval(mins => COALESCE(provider_profiles.slot_duration_minutes, 60))
        AND bookings.requested_at
            + make_interval(mins => COALESCE(provider_profiles.slot_duration_minutes, 60)) > $2::timestamp
      LIMIT 1
    `,
    [providerUserId, requestedAt]
  );

  return result.rowCount > 0;
}

async function hasClientProviderBookingAccess({ providerUserId, clientUserId }) {
  if (!Number.isInteger(Number(providerUserId)) || !Number.isInteger(Number(clientUserId))) {
    return false;
  }

  const result = await pool.query(
    `
      SELECT 1
      FROM bookings
      WHERE provider_user_id = $1
        AND client_user_id = $2
        AND status IN ('confirmed', 'completed')
      LIMIT 1
    `,
    [providerUserId, clientUserId]
  );

  return result.rowCount > 0;
}

async function createBooking({
  offerId,
  providerUserId,
  clientUserId,
  requestedAt,
  note,
  paymentStatus = "not_required",
  depositAmountCents = 0,
  stripeCheckoutSessionId = null,
  stripePaymentIntentId = null,
  paymentRequiredAt = null,
  paymentExpiresAt = null,
  client = pool
}) {
  const result = await client.query(
    `
      INSERT INTO bookings (
        offer_id, provider_user_id, client_user_id, requested_at, note,
        payment_status, deposit_amount_cents, stripe_checkout_session_id, stripe_payment_intent_id,
        payment_required_at, payment_expires_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *
    `,
    [
      offerId,
      providerUserId,
      clientUserId,
      requestedAt,
      note || null,
      paymentStatus,
      depositAmountCents || 0,
      stripeCheckoutSessionId || null,
      stripePaymentIntentId || null,
      paymentRequiredAt || null,
      paymentExpiresAt || null
    ]
  );

  return result.rows[0];
}

async function createBookingIfFree({ offerId, providerUserId, clientUserId, requestedAt, note }) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Zámek na řádku barbera serializuje souběžné pokusy o rezervaci —
    // bez něj projdou kontrola i INSERT dvakrát (TOCTOU).
    await client.query("SELECT 1 FROM users WHERE id = $1 FOR UPDATE", [providerUserId]);

    const conflict = await hasBookingConflict({ providerUserId, requestedAt, client });

    if (conflict) {
      await client.query("ROLLBACK");
      return { conflict: true, booking: null };
    }

    const booking = await createBooking({
      offerId,
      providerUserId,
      clientUserId,
      requestedAt,
      note,
      client
    });

    await client.query("COMMIT");
    return { conflict: false, booking };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function updateBookingPaymentSession({
  bookingId,
  clientUserId,
  paymentStatus,
  depositAmountCents,
  tipAmountCents = undefined,
  walletAppliedCents = undefined,
  stripeCheckoutSessionId,
  stripePaymentIntentId,
  paymentRequiredAt = undefined,
  paymentExpiresAt = undefined
}) {
  const result = await pool.query(
    `
      UPDATE bookings
      SET payment_status = $1,
          deposit_amount_cents = $2,
          wallet_applied_cents = COALESCE($3, wallet_applied_cents),
          stripe_checkout_session_id = $4,
          stripe_payment_intent_id = $5,
          payment_required_at = COALESCE($6, payment_required_at),
          payment_expires_at = COALESCE($7, payment_expires_at),
          tip_amount_cents = COALESCE($10, tip_amount_cents)
      WHERE id = $8
        AND client_user_id = $9
      RETURNING *
    `,
    [
      paymentStatus,
      depositAmountCents || 0,
      walletAppliedCents === undefined ? null : walletAppliedCents,
      stripeCheckoutSessionId || null,
      stripePaymentIntentId || null,
      paymentRequiredAt === undefined ? null : paymentRequiredAt,
      paymentExpiresAt === undefined ? null : paymentExpiresAt,
      bookingId,
      clientUserId,
      tipAmountCents === undefined ? null : tipAmountCents
    ]
  );

  return result.rows[0] || null;
}

async function updateBookingPaymentStatusByProvider({
  bookingId,
  providerUserId,
  paymentStatus,
  depositAmountCents,
  walletAppliedCents = undefined,
  stripeCheckoutSessionId = null,
  stripePaymentIntentId = null,
  paymentRequiredAt = undefined,
  paymentExpiresAt = undefined
}) {
  const result = await pool.query(
    `
      UPDATE bookings
      SET payment_status = $1,
          deposit_amount_cents = $2,
          wallet_applied_cents = COALESCE($3, wallet_applied_cents),
          stripe_checkout_session_id = $4,
          stripe_payment_intent_id = $5,
          payment_required_at = COALESCE($6, payment_required_at),
          payment_expires_at = COALESCE($7, payment_expires_at)
      WHERE id = $8
        AND provider_user_id = $9
      RETURNING *
    `,
    [
      paymentStatus,
      depositAmountCents || 0,
      walletAppliedCents === undefined ? null : walletAppliedCents,
      stripeCheckoutSessionId || null,
      stripePaymentIntentId || null,
      paymentRequiredAt === undefined ? null : paymentRequiredAt,
      paymentExpiresAt === undefined ? null : paymentExpiresAt,
      bookingId,
      providerUserId
    ]
  );

  return result.rows[0] || null;
}

async function deleteBookingByIdForClient({
  bookingId,
  clientUserId
}) {
  const result = await pool.query(
    `
      DELETE FROM bookings
      WHERE id = $1
        AND client_user_id = $2
        AND status = 'pending'
        AND payment_status = 'not_required'
      RETURNING id
    `,
    [bookingId, clientUserId]
  );

  return result.rowCount > 0;
}

async function markBookingPaidByCheckoutSession({
  stripeCheckoutSessionId,
  stripePaymentIntentId
}) {
  const result = await pool.query(
    `
      UPDATE bookings
      SET payment_status = 'paid',
          stripe_payment_intent_id = COALESCE($2, stripe_payment_intent_id),
          paid_at = COALESCE(paid_at, CURRENT_TIMESTAMP),
          payment_expires_at = NULL
      WHERE stripe_checkout_session_id = $1
        AND payment_status = 'requires_payment'
      RETURNING *
    `,
    [stripeCheckoutSessionId, stripePaymentIntentId || null]
  );

  return result.rows[0] || null;
}

async function findBookingByCheckoutSessionId(stripeCheckoutSessionId) {
  const result = await pool.query(
    `
      SELECT bookings.*,
             offers.title AS offer_title,
             provider.name AS provider_name,
             provider.email AS provider_email,
             client.name AS client_name,
             client.email AS client_email
      FROM bookings
      JOIN offers ON offers.id = bookings.offer_id
      JOIN users AS provider ON provider.id = bookings.provider_user_id
      JOIN users AS client ON client.id = bookings.client_user_id
      WHERE bookings.stripe_checkout_session_id = $1
      LIMIT 1
    `,
    [stripeCheckoutSessionId]
  );

  return result.rows[0] || null;
}

// Stripe nám řekl, že checkout vypršel — odkaz na něj už jen mate.
async function clearExpiredCheckoutSession(stripeCheckoutSessionId) {
  const result = await pool.query(
    `
      UPDATE bookings
      SET stripe_checkout_session_id = NULL
      WHERE stripe_checkout_session_id = $1
        AND payment_status <> 'paid'
      RETURNING *
    `,
    [stripeCheckoutSessionId]
  );

  return result.rows[0] || null;
}

async function markBookingPaidByWallet({
  bookingId,
  clientUserId,
  walletAppliedCents = undefined
}) {
  const result = await pool.query(
    `
      UPDATE bookings
      SET payment_status = 'paid',
          wallet_applied_cents = COALESCE($3, wallet_applied_cents),
          paid_at = COALESCE(paid_at, CURRENT_TIMESTAMP),
          payment_expires_at = NULL
      WHERE id = $1
        AND client_user_id = $2
        AND payment_status = 'requires_payment'
      RETURNING *
    `,
    [bookingId, clientUserId, walletAppliedCents === undefined ? null : walletAppliedCents]
  );

  return result.rows[0] || null;
}

async function findBookingByIdForClient({ bookingId, clientUserId }) {
  const result = await pool.query(
    `
      SELECT bookings.*,
             offers.id AS offer_id,
             offers.title AS offer_title,
             offers.duration_minutes,
             offers.numeric_price,
             offers.price AS offer_price,
             users.email AS client_email
      FROM bookings
      JOIN offers ON offers.id = bookings.offer_id
      JOIN users ON users.id = bookings.client_user_id
      WHERE bookings.id = $1
        AND bookings.client_user_id = $2
      LIMIT 1
    `,
    [bookingId, clientUserId]
  );

  return result.rows[0] || null;
}

async function markBookingCompletedByProvider({ bookingId, providerUserId }) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const bookingResult = await client.query(
      `
        SELECT bookings.*,
               offers.numeric_price,
               offers.price
        FROM bookings
        JOIN offers ON offers.id = bookings.offer_id
        WHERE bookings.id = $1
          AND bookings.provider_user_id = $2
          AND bookings.status = 'confirmed'
          AND bookings.payment_status <> 'requires_payment'
        FOR UPDATE
      `,
      [bookingId, providerUserId]
    );

    const booking = bookingResult.rows[0];

    if (!booking) {
      await client.query("ROLLBACK");
      return null;
    }

    const providerCompletedAt = booking.provider_completed_at || new Date().toISOString();
    const bothConfirmed = Boolean(providerCompletedAt && booking.client_completed_at);
    const nextStatus = bothConfirmed ? "completed" : "confirmed";
    const completedAt = bothConfirmed ? (booking.completed_at || new Date().toISOString()) : null;
    const numericPrice = normalizeOptionalNumber(booking.numeric_price) || 0;
    const shouldAwardCredit = bothConfirmed && !booking.credit_awarded_at && numericPrice > 0;
    const creditAwardedAt = shouldAwardCredit ? new Date().toISOString() : booking.credit_awarded_at;
    const creditedAmount = shouldAwardCredit ? numericPrice : Number(booking.credited_amount || 0);

    const updateResult = await client.query(
      `
        UPDATE bookings
        SET provider_completed_at = COALESCE(provider_completed_at, $1),
            status = $2,
            completed_at = COALESCE($3, completed_at),
            credited_amount = $4,
            credit_awarded_at = $5
        WHERE id = $6
        RETURNING *
      `,
      [providerCompletedAt, nextStatus, completedAt, creditedAmount, creditAwardedAt, bookingId]
    );

    if (shouldAwardCredit) {
      await client.query(
        `
          UPDATE provider_profiles
          SET credits_balance = COALESCE(credits_balance, 0) + $1,
              credits_total_earned = COALESCE(credits_total_earned, 0) + $1
          WHERE user_id = $2
        `,
        [numericPrice, providerUserId]
      );
    }

    await client.query("COMMIT");
    return updateResult.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function markBookingCompletedByClient({ bookingId, clientUserId }) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const bookingResult = await client.query(
      `
        SELECT bookings.*,
               offers.numeric_price,
               offers.price
        FROM bookings
        JOIN offers ON offers.id = bookings.offer_id
        WHERE bookings.id = $1
          AND bookings.client_user_id = $2
          AND bookings.status = 'confirmed'
          AND bookings.payment_status <> 'requires_payment'
        FOR UPDATE
      `,
      [bookingId, clientUserId]
    );

    const booking = bookingResult.rows[0];

    if (!booking) {
      await client.query("ROLLBACK");
      return null;
    }

    const clientCompletedAt = booking.client_completed_at || new Date().toISOString();
    const bothConfirmed = Boolean(clientCompletedAt && booking.provider_completed_at);
    const nextStatus = bothConfirmed ? "completed" : "confirmed";
    const completedAt = bothConfirmed ? (booking.completed_at || new Date().toISOString()) : null;
    const numericPrice = normalizeOptionalNumber(booking.numeric_price) || 0;
    const shouldAwardCredit = bothConfirmed && !booking.credit_awarded_at && numericPrice > 0;
    const creditAwardedAt = shouldAwardCredit ? new Date().toISOString() : booking.credit_awarded_at;
    const creditedAmount = shouldAwardCredit ? numericPrice : Number(booking.credited_amount || 0);

    const updateResult = await client.query(
      `
        UPDATE bookings
        SET client_completed_at = COALESCE(client_completed_at, $1),
            status = $2,
            completed_at = COALESCE($3, completed_at),
            credited_amount = $4,
            credit_awarded_at = $5
        WHERE id = $6
        RETURNING *
      `,
      [clientCompletedAt, nextStatus, completedAt, creditedAmount, creditAwardedAt, bookingId]
    );

    if (shouldAwardCredit) {
      await client.query(
        `
          UPDATE provider_profiles
          SET credits_balance = COALESCE(credits_balance, 0) + $1,
              credits_total_earned = COALESCE(credits_total_earned, 0) + $1
          WHERE user_id = $2
        `,
        [numericPrice, booking.provider_user_id]
      );
    }

    await client.query("COMMIT");
    return updateResult.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function recordSearchQuery(query) {
  const normalizedQuery = normalizeSearchQuery(query);

  if (normalizedQuery.length < 2) {
    return null;
  }

  const result = await pool.query(
    `
      INSERT INTO popular_searches (query_text, normalized_query, search_count, updated_at)
      VALUES ($1::VARCHAR(120), unaccent(LOWER($1::VARCHAR(120))), 1, CURRENT_TIMESTAMP)
      ON CONFLICT (normalized_query)
      DO UPDATE SET
        query_text = EXCLUDED.query_text,
        search_count = popular_searches.search_count + 1,
        updated_at = CURRENT_TIMESTAMP
      RETURNING query_text, search_count, updated_at
    `,
    [normalizedQuery]
  );

  return result.rows[0] || null;
}

async function listPopularSearchQueries(limit = 8) {
  const result = await pool.query(
    `
      SELECT query_text, search_count, updated_at
      FROM popular_searches
      ORDER BY search_count DESC, updated_at DESC
      LIMIT $1
    `,
    [limit]
  );

  return result.rows;
}

async function recordOfferView({ offerId, viewerUserId, sessionId }) {
  // Deduplicate: max 1 view per session/user per offer per 24 hours
  const dedupCol = viewerUserId ? "viewer_user_id" : "session_id";
  const dedupVal = viewerUserId || sessionId;

  if (dedupVal) {
    const existing = await pool.query(
      `SELECT 1 FROM offer_views
       WHERE offer_id = $1
         AND ${dedupCol} = $2
         AND viewed_at >= NOW() - INTERVAL '24 hours'
       LIMIT 1`,
      [offerId, dedupVal]
    );
    if (existing.rowCount > 0) {
      return null;
    }
  }

  const result = await pool.query(
    `INSERT INTO offer_views (offer_id, viewer_user_id, session_id)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [offerId, viewerUserId || null, sessionId || null]
  );

  return result.rows[0] || null;
}

async function recordRequestView({ requestId, viewerUserId, sessionId }) {
  // Deduplicate: max 1 view per session/user per request per 24 hours
  const dedupCol = viewerUserId ? "viewer_user_id" : "session_id";
  const dedupVal = viewerUserId || sessionId;

  if (dedupVal) {
    const existing = await pool.query(
      `SELECT 1 FROM request_views
       WHERE request_id = $1
         AND ${dedupCol} = $2
         AND viewed_at >= NOW() - INTERVAL '24 hours'
       LIMIT 1`,
      [requestId, dedupVal]
    );
    if (existing.rowCount > 0) {
      return null;
    }
  }

  const result = await pool.query(
    `INSERT INTO request_views (request_id, viewer_user_id, session_id)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [requestId, viewerUserId || null, sessionId || null]
  );

  return result.rows[0] || null;
}

async function searchPublicRequests(filters = {}) {
  const offerOnlyFilterKeys = [
    "city",
    "userCity",
    "minPrice",
    "maxPrice",
    "minRating",
    "barberTier",
    "clientType",
    "availableDate"
  ];

  if (offerOnlyFilterKeys.some((key) => filters[key])) {
    return [];
  }

  const built = buildRequestFilters(filters);
  const allWhere = [getActiveRequestClause("requests"), ...built.where];
  const whereClause = allWhere.length ? `WHERE ${allWhere.join(" AND ")}` : "";

  const result = await pool.query(
    `
      SELECT requests.id, requests.user_id, requests.title, requests.description, requests.budget, requests.created_at,
             COALESCE(request_view_totals.total_views, 0) AS total_views,
             users.name AS author_name
      FROM requests
      JOIN users ON users.id = requests.user_id
      LEFT JOIN (
        SELECT request_id, COUNT(*) AS total_views
        FROM request_views
        GROUP BY request_id
      ) AS request_view_totals ON request_view_totals.request_id = requests.id
      ${whereClause}
      ORDER BY requests.created_at DESC
      LIMIT 50
    `,
    built.values
  );

  return result.rows;
}

async function searchPublicOffers(filters = {}) {
  const built = buildOfferFilters(filters);
  const allWhere = [
    getActiveOfferClause("offers"),
    ...built.where,
    "provider_profiles.verification_status = 'approved'"
  ];

  if (isEmailVerificationRequired()) {
    allWhere.push("users.email_verified_at IS NOT NULL");
  }

  const whereClause = allWhere.length ? `WHERE ${allWhere.join(" AND ")}` : "";

  const result = await pool.query(
    `
      WITH provider_booking_totals AS (
        SELECT provider_user_id,
               COUNT(*) FILTER (WHERE status IN ('confirmed', 'completed')) AS total_cuts
        FROM bookings
        GROUP BY provider_user_id
      ),
      king_provider AS (
        SELECT provider_user_id
        FROM (
          SELECT bookings.provider_user_id,
                 COUNT(*) FILTER (WHERE bookings.status IN ('confirmed', 'completed')) AS total_cuts,
                 COALESCE(MAX(provider_profiles.average_rating), 0) AS average_rating,
                 COALESCE(MAX(provider_profiles.review_count), 0) AS review_count
          FROM bookings
          LEFT JOIN provider_profiles ON provider_profiles.user_id = bookings.provider_user_id
          GROUP BY bookings.provider_user_id
          ORDER BY total_cuts DESC, average_rating DESC, review_count DESC, bookings.provider_user_id ASC
          LIMIT 1
        ) AS ranked_provider
      )
      SELECT offers.id, offers.user_id, offers.title, offers.description, offers.price, offers.numeric_price,
             offers.service_category, offers.duration_minutes, offers.price_details,
             offers.client_type, offers.available_at, offers.city, offers.latitude, offers.longitude, offers.created_at,
             COALESCE(offer_view_totals.total_views, 0) AS total_views,
             users.name AS author_name, users.email AS author_email, users.email_verified_at,
             provider_profiles.phone, provider_profiles.profile_photo_url, provider_profiles.bio,
             provider_profiles.city AS provider_city, provider_profiles.latitude AS provider_latitude,
             provider_profiles.longitude AS provider_longitude, provider_profiles.travel_km,
             provider_profiles.service_area, provider_profiles.average_rating, provider_profiles.review_count,
             provider_profiles.verification_status,
             CASE
               WHEN users.phone_verified_at IS NOT NULL
                AND users.phone_verified_number IS NOT NULL
                AND users.phone_verified_number = provider_profiles.phone_normalized
               THEN users.phone_verified_at
               ELSE NULL
             END AS phone_verified_at,
             provider_profiles.cancellation_policy, provider_profiles.accepts_phone_contact,
             provider_profiles.accepts_email_contact, provider_profiles.slot_duration_minutes,
             provider_profiles.buffer_minutes, provider_profiles.minimum_notice_hours,
             COALESCE(provider_booking_totals.total_cuts, 0) AS total_cuts,
             CASE WHEN king_provider.provider_user_id IS NOT NULL THEN TRUE ELSE FALSE END AS is_king
      FROM offers
      JOIN users ON users.id = offers.user_id
      LEFT JOIN provider_profiles ON provider_profiles.user_id = offers.user_id
      LEFT JOIN provider_booking_totals ON provider_booking_totals.provider_user_id = offers.user_id
      LEFT JOIN king_provider ON king_provider.provider_user_id = offers.user_id
      LEFT JOIN (
        SELECT offer_id, COUNT(*) AS total_views
        FROM offer_views
        GROUP BY offer_id
      ) AS offer_view_totals ON offer_view_totals.offer_id = offers.id
      ${whereClause}
      ORDER BY COALESCE(provider_profiles.average_rating, 0) DESC, offers.created_at DESC
      LIMIT 50
    `,
    built.values
  );

  let offers = result.rows.map((offer) => ({
    ...enrichOfferWithBarberRanking(offer),
    email_verified: !isEmailVerificationRequired() || Boolean(offer.email_verified_at),
    numeric_price: normalizeOptionalNumber(offer.numeric_price),
    average_rating: normalizeOptionalNumber(offer.average_rating)
  }));

  offers = await enrichOffersWithPreciseDistance(offers, {
    latitude: filters.userLatitude,
    longitude: filters.userLongitude
  });

  const offersWithMedia = attachOfferMedia(
    offers,
    await listOfferMediaByOfferIds(offers.map((offer) => offer.id))
  );

  return offersWithMedia.filter((offer) => {
    if (filters.userCity) {
      const providerCity = String(offer.provider_city || offer.city || "").toLowerCase();
      const userCity = String(filters.userCity).trim().toLowerCase();
      return !providerCity || providerCity === userCity;
    }

    return true;
  }).filter((offer) => {
    if (!filters.barberTier) {
      return true;
    }

    if (filters.barberTier === "king") {
      return offer.is_king;
    }

    return offer.barber_tier === filters.barberTier;
  }).filter((offer) => {
    const maxDistanceKm = Number(filters.maxDistanceKm || 0);
    const hasOriginCoordinates = Number.isFinite(Number(filters.userLatitude)) && Number.isFinite(Number(filters.userLongitude));

    if (!Number.isFinite(maxDistanceKm) || maxDistanceKm <= 0 || !hasOriginCoordinates) {
      return true;
    }

    const distanceKm = Number(offer.distance_km);
    if (!Number.isFinite(distanceKm)) {
      return false;
    }

    return distanceKm <= maxDistanceKm;
  }).map((offer) => ({
    ...offer,
    recommendation_score: calculateOfferRecommendationScore(offer, filters)
  })).sort((a, b) =>
    Number(b.recommendation_score || 0) - Number(a.recommendation_score || 0)
    || Number(b.total_cuts || 0) - Number(a.total_cuts || 0)
    || Number(b.average_rating || 0) - Number(a.average_rating || 0)
    || new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

async function getAdminMarketplaceMetrics() {
  const result = await pool.query(
    `
      WITH base AS (
        SELECT
          (SELECT COUNT(*)::int FROM users) AS total_users,
          (SELECT COUNT(*)::int FROM users WHERE role = 'nabizejici') AS total_providers,
          (SELECT COUNT(*)::int FROM users WHERE role = 'poptavajici') AS total_clients,
          (SELECT COUNT(*)::int FROM provider_profiles WHERE verification_status = 'approved') AS approved_providers,
          (SELECT COUNT(*)::int FROM provider_profiles WHERE verification_status = 'pending_review') AS pending_provider_reviews,
          (SELECT COUNT(*)::int FROM offers WHERE ${getActiveOfferClause("offers")}) AS total_offers,
          (SELECT COUNT(*)::int FROM requests WHERE ${getActiveRequestClause("requests")}) AS total_requests,
          (SELECT COUNT(*)::int FROM bookings) AS total_bookings,
          (SELECT COUNT(*)::int FROM bookings WHERE status = 'confirmed') AS confirmed_bookings,
          (SELECT COUNT(*)::int FROM bookings WHERE status = 'completed') AS completed_bookings,
          (SELECT COUNT(*)::int FROM bookings WHERE payment_status = 'requires_payment') AS pending_payment_bookings,
          (SELECT COUNT(*)::int FROM bookings WHERE payment_status = 'paid') AS paid_bookings,
          (SELECT COUNT(*)::int FROM bookings WHERE payment_status = 'refunded') AS refunded_bookings,
          (SELECT COALESCE(SUM(deposit_amount_cents), 0)::bigint FROM bookings WHERE payment_status = 'paid') AS paid_volume_cents,
          (SELECT COUNT(*)::int FROM conversations) AS total_conversations,
          (SELECT COUNT(*)::int FROM conversation_messages) AS total_messages,
          (SELECT COUNT(*)::int FROM popular_searches) AS tracked_search_queries,
          (SELECT COALESCE(SUM(search_count), 0)::int FROM popular_searches) AS total_searches
      )
      SELECT *,
             CASE WHEN total_users > 0 THEN ROUND((total_providers::numeric / total_users::numeric) * 100, 1) ELSE 0 END AS provider_share_pct,
             CASE WHEN total_providers > 0 THEN ROUND((approved_providers::numeric / total_providers::numeric) * 100, 1) ELSE 0 END AS provider_approval_pct,
             CASE WHEN total_offers > 0 THEN ROUND((total_bookings::numeric / total_offers::numeric) * 100, 1) ELSE 0 END AS booking_per_offer_pct,
             CASE WHEN total_bookings > 0 THEN ROUND((completed_bookings::numeric / total_bookings::numeric) * 100, 1) ELSE 0 END AS booking_completion_pct
      FROM base
    `
  );

  return result.rows[0] || null;
}

async function listRequests() {
  return searchPublicRequests();
}

async function listOffers() {
  return searchPublicOffers();
}

async function listReviewsForProvider(providerUserId) {
  const result = await pool.query(
    `
      SELECT reviews.id, reviews.rating, reviews.comment, reviews.created_at, reviews.offer_id,
             users.name AS author_name
      FROM reviews
      JOIN users ON users.id = reviews.author_user_id
      WHERE provider_user_id = $1
      ORDER BY reviews.created_at DESC
    `,
    [providerUserId]
  );

  return result.rows;
}

async function listReviewsForOffer(offerId) {
  const result = await pool.query(
    `
      SELECT reviews.id, reviews.rating, reviews.comment, reviews.created_at,
             users.name AS author_name
      FROM reviews
      JOIN users ON users.id = reviews.author_user_id
      WHERE offer_id = $1
      ORDER BY reviews.created_at DESC
    `,
    [offerId]
  );

  return result.rows;
}

async function listRequestsByUser(userId) {
  const result = await pool.query(
    `
      SELECT id, title, description, budget, expires_at, created_at
           , COALESCE(request_view_totals.total_views, 0) AS total_views
      FROM requests
      LEFT JOIN (
        SELECT request_id, COUNT(*) AS total_views
        FROM request_views
        GROUP BY request_id
      ) AS request_view_totals ON request_view_totals.request_id = requests.id
      WHERE user_id = $1
        AND ${getActiveRequestClause("requests")}
      ORDER BY created_at DESC
    `,
    [userId]
  );

  return result.rows;
}

async function listOffersByUser(userId) {
  const result = await pool.query(
    `
      SELECT offers.id, offers.user_id, offers.title, offers.description, offers.price, offers.numeric_price,
             offers.service_category, offers.duration_minutes, offers.price_details,
             offers.client_type, offers.available_at, offers.city, offers.latitude, offers.longitude, offers.created_at,
             provider_profiles.profile_photo_url, provider_profiles.bio, provider_profiles.phone,
             users.email_verified_at,
             CASE
               WHEN users.phone_verified_at IS NOT NULL
                AND users.phone_verified_number IS NOT NULL
                AND users.phone_verified_number = provider_profiles.phone_normalized
               THEN users.phone_verified_at
               ELSE NULL
             END AS phone_verified_at,
             provider_profiles.city AS provider_city, provider_profiles.average_rating, provider_profiles.review_count,
             provider_profiles.verification_status,
             provider_profiles.cancellation_policy, provider_profiles.accepts_phone_contact,
             provider_profiles.accepts_email_contact, provider_profiles.slot_duration_minutes,
             provider_profiles.buffer_minutes, provider_profiles.minimum_notice_hours,
             COALESCE(offer_view_totals.total_views, 0) AS total_views,
             COALESCE(active_booking_totals.active_bookings, 0) AS active_bookings
      FROM offers
      JOIN users ON users.id = offers.user_id
      LEFT JOIN provider_profiles ON provider_profiles.user_id = offers.user_id
      LEFT JOIN (
        SELECT offer_id, COUNT(*) AS total_views
        FROM offer_views
        GROUP BY offer_id
      ) AS offer_view_totals ON offer_view_totals.offer_id = offers.id
      LEFT JOIN (
        SELECT offer_id, COUNT(*) FILTER (WHERE status IN ('pending', 'confirmed')) AS active_bookings
        FROM bookings
        GROUP BY offer_id
      ) AS active_booking_totals ON active_booking_totals.offer_id = offers.id
      WHERE offers.user_id = $1
        AND ${getActiveOfferClause("offers")}
      ORDER BY offers.created_at DESC
    `,
    [userId]
  );

  return attachOfferMedia(
    result.rows.map((row) => ({
      ...row,
      email_verified: !isEmailVerificationRequired() || Boolean(row.email_verified_at)
    })),
    await listOfferMediaByOfferIds(result.rows.map((offer) => offer.id))
  );
}

async function listFavoriteProvidersByUser(userId) {
  const result = await pool.query(
    `
      SELECT users.id AS user_id, users.name, users.email, users.email_verified_at,
             provider_profiles.phone, provider_profiles.profile_photo_url, provider_profiles.bio,
             provider_profiles.city, provider_profiles.travel_km, provider_profiles.service_area,
             provider_profiles.average_rating, provider_profiles.review_count,
             provider_profiles.verification_status, provider_profiles.accepts_phone_contact,
             provider_profiles.accepts_email_contact, provider_profiles.cancellation_policy,
             favorite_providers.created_at AS favorited_at,
             CASE
               WHEN users.phone_verified_at IS NOT NULL
                AND users.phone_verified_number IS NOT NULL
                AND users.phone_verified_number = provider_profiles.phone_normalized
               THEN users.phone_verified_at
               ELSE NULL
             END AS phone_verified_at
      FROM favorite_providers
      JOIN users ON users.id = favorite_providers.provider_user_id
      JOIN provider_profiles ON provider_profiles.user_id = users.id
      WHERE favorite_providers.user_id = $1
      ORDER BY favorite_providers.created_at DESC
    `,
    [userId]
  );

  return result.rows.map((row) => ({
    ...row,
    email_verified: !isEmailVerificationRequired() || Boolean(row.email_verified_at)
  }));
}

async function listSavedOffersByUser(userId) {
  const result = await pool.query(
    `
      SELECT offers.id, offers.user_id, offers.title, offers.description, offers.price, offers.numeric_price,
             offers.service_category, offers.duration_minutes, offers.price_details,
             offers.client_type, offers.available_at, offers.city, offers.latitude, offers.longitude, offers.created_at,
             saved_offers.created_at AS saved_at,
             users.name AS author_name, users.email_verified_at,
             provider_profiles.phone, provider_profiles.profile_photo_url, provider_profiles.bio,
             provider_profiles.city AS provider_city, provider_profiles.travel_km, provider_profiles.service_area,
             provider_profiles.average_rating, provider_profiles.review_count, provider_profiles.verification_status,
             CASE
               WHEN users.phone_verified_at IS NOT NULL
                AND users.phone_verified_number IS NOT NULL
                AND users.phone_verified_number = provider_profiles.phone_normalized
               THEN users.phone_verified_at
               ELSE NULL
             END AS phone_verified_at,
             provider_profiles.cancellation_policy, provider_profiles.accepts_phone_contact,
             provider_profiles.accepts_email_contact
      FROM saved_offers
      JOIN offers ON offers.id = saved_offers.offer_id
      JOIN users ON users.id = offers.user_id
      LEFT JOIN provider_profiles ON provider_profiles.user_id = offers.user_id
      WHERE saved_offers.user_id = $1
        AND ${getActiveOfferClause("offers")}
      ORDER BY saved_offers.created_at DESC
    `,
    [userId]
  );

  return attachOfferMedia(
    result.rows.map((row) => ({
      ...row,
      email_verified: !isEmailVerificationRequired() || Boolean(row.email_verified_at),
      numeric_price: normalizeOptionalNumber(row.numeric_price),
      average_rating: normalizeOptionalNumber(row.average_rating)
    })),
    await listOfferMediaByOfferIds(result.rows.map((offer) => offer.id))
  );
}

async function isProviderFavoritedByUser({ userId, providerUserId }) {
  const result = await pool.query(
    `
      SELECT 1
      FROM favorite_providers
      WHERE user_id = $1 AND provider_user_id = $2
      LIMIT 1
    `,
    [userId, providerUserId]
  );

  return Boolean(result.rows[0]);
}

async function isOfferSavedByUser({ userId, offerId }) {
  const result = await pool.query(
    `
      SELECT 1
      FROM saved_offers
      WHERE user_id = $1 AND offer_id = $2
      LIMIT 1
    `,
    [userId, offerId]
  );

  return Boolean(result.rows[0]);
}

async function saveOfferForUser({ userId, offerId }) {
  await pool.query(
    `
      INSERT INTO saved_offers (user_id, offer_id)
      VALUES ($1, $2)
      ON CONFLICT (user_id, offer_id) DO NOTHING
    `,
    [userId, offerId]
  );
}

async function unsaveOfferForUser({ userId, offerId }) {
  await pool.query(
    `
      DELETE FROM saved_offers
      WHERE user_id = $1 AND offer_id = $2
    `,
    [userId, offerId]
  );
}

async function favoriteProviderForUser({ userId, providerUserId }) {
  await pool.query(
    `
      INSERT INTO favorite_providers (user_id, provider_user_id)
      VALUES ($1, $2)
      ON CONFLICT (user_id, provider_user_id) DO NOTHING
    `,
    [userId, providerUserId]
  );
}

async function unfavoriteProviderForUser({ userId, providerUserId }) {
  await pool.query(
    `
      DELETE FROM favorite_providers
      WHERE user_id = $1 AND provider_user_id = $2
    `,
    [userId, providerUserId]
  );
}

async function listPublicOffersByProvider(userId, { excludeOfferId = null, limit = 6 } = {}) {
  const values = [userId];
  let excludeClause = "";
  let limitValue = Number(limit) || 6;

  if (excludeOfferId) {
    values.push(excludeOfferId);
    excludeClause = `AND offers.id <> $${values.length}`;
  }

  values.push(limitValue);

  const visibilityClause = buildPublicProviderVisibilityClause();
  const result = await pool.query(
    `
      WITH provider_booking_totals AS (
        SELECT offer_id,
               COUNT(*) FILTER (WHERE status IN ('pending', 'confirmed')) AS active_bookings,
               COUNT(*) FILTER (WHERE status IN ('confirmed', 'completed')) AS total_cuts
        FROM bookings
        GROUP BY offer_id
      ),
      king_provider AS (
        SELECT provider_user_id
        FROM (
          SELECT bookings.provider_user_id,
                 COUNT(*) FILTER (WHERE bookings.status IN ('confirmed', 'completed')) AS total_cuts,
                 COALESCE(MAX(provider_profiles.average_rating), 0) AS average_rating,
                 COALESCE(MAX(provider_profiles.review_count), 0) AS review_count
          FROM bookings
          LEFT JOIN provider_profiles ON provider_profiles.user_id = bookings.provider_user_id
          GROUP BY bookings.provider_user_id
          ORDER BY total_cuts DESC, average_rating DESC, review_count DESC, bookings.provider_user_id ASC
          LIMIT 1
        ) AS ranked_provider
      )
      SELECT offers.id, offers.user_id, offers.title, offers.description, offers.price, offers.numeric_price,
             offers.service_category, offers.duration_minutes, offers.price_details,
             offers.client_type, offers.available_at, offers.city, offers.latitude, offers.longitude, offers.created_at,
             COALESCE(offer_view_totals.total_views, 0) AS total_views,
             users.name AS author_name, users.email AS author_email, users.email_verified_at,
             provider_profiles.phone, provider_profiles.profile_photo_url, provider_profiles.bio,
             provider_profiles.city AS provider_city, provider_profiles.latitude AS provider_latitude,
             provider_profiles.longitude AS provider_longitude, provider_profiles.travel_km,
             provider_profiles.service_area, provider_profiles.average_rating, provider_profiles.review_count,
             provider_profiles.verification_status,
             CASE
               WHEN users.phone_verified_at IS NOT NULL
                AND users.phone_verified_number IS NOT NULL
                AND users.phone_verified_number = provider_profiles.phone_normalized
               THEN users.phone_verified_at
               ELSE NULL
             END AS phone_verified_at,
             provider_profiles.cancellation_policy, provider_profiles.accepts_phone_contact,
             provider_profiles.accepts_email_contact, provider_profiles.slot_duration_minutes,
             provider_profiles.buffer_minutes, provider_profiles.minimum_notice_hours,
             COALESCE(provider_booking_totals.total_cuts, 0) AS total_cuts,
             COALESCE(provider_booking_totals.active_bookings, 0) AS active_bookings,
             CASE WHEN king_provider.provider_user_id IS NOT NULL THEN TRUE ELSE FALSE END AS is_king
      FROM offers
      JOIN users ON users.id = offers.user_id
      LEFT JOIN provider_profiles ON provider_profiles.user_id = offers.user_id
      LEFT JOIN provider_booking_totals ON provider_booking_totals.offer_id = offers.id
      LEFT JOIN king_provider ON king_provider.provider_user_id = offers.user_id
      LEFT JOIN (
        SELECT offer_id, COUNT(*) AS total_views
        FROM offer_views
        GROUP BY offer_id
      ) AS offer_view_totals ON offer_view_totals.offer_id = offers.id
      WHERE offers.user_id = $1
        AND ${getActiveOfferClause("offers")}
        ${excludeClause}
        ${visibilityClause}
      ORDER BY offers.created_at DESC
      LIMIT $${values.length}
    `,
    values
  );

  const offersWithMedia = attachOfferMedia(
    result.rows.map((offer) => ({
      ...enrichOfferWithBarberRanking(offer),
      email_verified: !isEmailVerificationRequired() || Boolean(offer.email_verified_at),
      numeric_price: normalizeOptionalNumber(offer.numeric_price),
      average_rating: normalizeOptionalNumber(offer.average_rating)
    })),
    await listOfferMediaByOfferIds(result.rows.map((offer) => offer.id))
  );

  return offersWithMedia.map((offer) => ({
    ...offer,
    recommendation_score: calculateOfferRecommendationScore(offer)
  }));
}

async function findOfferById(offerId) {
  const visibilityClause = buildPublicProviderVisibilityClause();
  const result = await pool.query(
    `
      WITH offer_booking_totals AS (
        SELECT offer_id,
               COUNT(*) FILTER (WHERE status IN ('pending', 'confirmed')) AS active_bookings,
               COUNT(*) FILTER (WHERE status IN ('confirmed', 'completed')) AS total_cuts
        FROM bookings
        GROUP BY offer_id
      ),
      king_provider AS (
        SELECT provider_user_id
        FROM (
          SELECT bookings.provider_user_id,
                 COUNT(*) FILTER (WHERE bookings.status IN ('confirmed', 'completed')) AS total_cuts,
                 COALESCE(MAX(provider_profiles.average_rating), 0) AS average_rating,
                 COALESCE(MAX(provider_profiles.review_count), 0) AS review_count
          FROM bookings
          LEFT JOIN provider_profiles ON provider_profiles.user_id = bookings.provider_user_id
          GROUP BY bookings.provider_user_id
          ORDER BY total_cuts DESC, average_rating DESC, review_count DESC, bookings.provider_user_id ASC
          LIMIT 1
        ) AS ranked_provider
      )
      SELECT offers.id, offers.user_id, offers.title, offers.description, offers.price, offers.numeric_price,
             offers.service_category, offers.duration_minutes, offers.price_details,
             offers.client_type, offers.available_at, offers.city, offers.latitude, offers.longitude, offers.created_at,
             COALESCE(offer_view_totals.total_views, 0) AS total_views,
             users.name AS author_name, users.email AS author_email, users.email_verified_at,
             provider_profiles.phone, provider_profiles.profile_photo_url, provider_profiles.bio,
             provider_profiles.city AS provider_city, provider_profiles.latitude AS provider_latitude,
             provider_profiles.longitude AS provider_longitude, provider_profiles.travel_km,
             provider_profiles.service_area, provider_profiles.average_rating, provider_profiles.review_count,
             provider_profiles.verification_status,
             CASE
               WHEN users.phone_verified_at IS NOT NULL
                AND users.phone_verified_number IS NOT NULL
                AND users.phone_verified_number = provider_profiles.phone_normalized
               THEN users.phone_verified_at
               ELSE NULL
             END AS phone_verified_at,
             provider_profiles.cancellation_policy, provider_profiles.accepts_phone_contact,
             provider_profiles.accepts_email_contact, provider_profiles.slot_duration_minutes,
             provider_profiles.buffer_minutes, provider_profiles.minimum_notice_hours,
             COALESCE(offer_booking_totals.total_cuts, 0) AS total_cuts,
             COALESCE(offer_booking_totals.active_bookings, 0) AS active_bookings,
             CASE WHEN king_provider.provider_user_id IS NOT NULL THEN TRUE ELSE FALSE END AS is_king
      FROM offers
      JOIN users ON users.id = offers.user_id
      LEFT JOIN provider_profiles ON provider_profiles.user_id = offers.user_id
      LEFT JOIN offer_booking_totals ON offer_booking_totals.offer_id = offers.id
      LEFT JOIN king_provider ON king_provider.provider_user_id = offers.user_id
      LEFT JOIN (
        SELECT offer_id, COUNT(*) AS total_views
        FROM offer_views
        GROUP BY offer_id
      ) AS offer_view_totals ON offer_view_totals.offer_id = offers.id
      WHERE offers.id = $1
        ${visibilityClause}
    `,
    [offerId]
  );

  const offer = result.rows[0] || null;

  if (!offer) {
    return null;
  }

  const [media] = attachOfferMedia(
    [{
      ...enrichOfferWithBarberRanking(offer),
      email_verified: !isEmailVerificationRequired() || Boolean(offer.email_verified_at),
      numeric_price: normalizeOptionalNumber(offer.numeric_price),
      average_rating: normalizeOptionalNumber(offer.average_rating)
    }],
    await listOfferMediaByOfferIds([offer.id])
  );

  return {
    ...media,
    recommendation_score: calculateOfferRecommendationScore(media)
  };
}

async function findRequestById(requestId) {
  const result = await pool.query(
    `
      SELECT requests.id, requests.user_id, requests.title, requests.description, requests.budget, requests.expires_at, requests.created_at,
             COALESCE(request_view_totals.total_views, 0) AS total_views,
             users.name AS author_name
      FROM requests
      JOIN users ON users.id = requests.user_id
      LEFT JOIN (
        SELECT request_id, COUNT(*) AS total_views
        FROM request_views
        GROUP BY request_id
      ) AS request_view_totals ON request_view_totals.request_id = requests.id
      WHERE requests.id = $1
        AND ${getActiveRequestClause("requests")}
    `,
    [requestId]
  );

  return result.rows[0] || null;
}

async function listRequestResponses(requestId, viewerUserId = null, isOwner = false) {
  const values = [requestId];
  let viewerClause = "";

  if (!isOwner && viewerUserId) {
    values.push(viewerUserId);
    viewerClause = `AND request_responses.provider_user_id = $2`;
  } else if (!isOwner) {
    return [];
  }

  const result = await pool.query(
    `
      SELECT request_responses.id, request_responses.request_id, request_responses.offer_id,
             request_responses.provider_user_id, request_responses.message, request_responses.created_at,
             offers.title AS offer_title, offers.price AS offer_price, offers.available_at,
             users.name AS provider_name,
             provider_profiles.profile_photo_url, provider_profiles.city AS provider_city,
             provider_profiles.average_rating, provider_profiles.review_count
      FROM request_responses
      JOIN offers ON offers.id = request_responses.offer_id
      JOIN users ON users.id = request_responses.provider_user_id
      LEFT JOIN provider_profiles ON provider_profiles.user_id = request_responses.provider_user_id
      WHERE request_responses.request_id = $1
      ${viewerClause}
      ORDER BY request_responses.created_at DESC
    `,
    values
  );

  return result.rows.map((row) => ({
    ...row,
    average_rating: normalizeOptionalNumber(row.average_rating)
  }));
}

async function getProviderOfferStats(userId, days = 30) {
  const safeDays = [1, 7, 14, 30].includes(Number(days)) ? Number(days) : 30;
  const interval = `${safeDays - 1} days`;

  const [summaryResult, chartResult, offersResult] = await Promise.all([
    pool.query(
      `
        WITH my_offers AS (
          SELECT id
          FROM offers
          WHERE user_id = $1
            AND ${getActiveOfferClause("offers")}
        ),
        view_totals AS (
          SELECT offer_id, COUNT(*) AS total_views
          FROM offer_views
          WHERE offer_id IN (SELECT id FROM my_offers)
            AND viewed_at >= CURRENT_DATE - INTERVAL '${interval}'
          GROUP BY offer_id
        ),
        booking_totals AS (
          SELECT offer_id, COUNT(*) FILTER (WHERE status IN ('pending', 'confirmed')) AS active_bookings
          FROM bookings
          WHERE offer_id IN (SELECT id FROM my_offers)
          GROUP BY offer_id
        )
        SELECT
          (SELECT COUNT(*) FROM my_offers) AS total_offers,
          COALESCE(SUM(view_totals.total_views), 0) AS total_views,
          COALESCE(SUM(booking_totals.active_bookings), 0) AS active_bookings
        FROM my_offers
        LEFT JOIN view_totals ON view_totals.offer_id = my_offers.id
        LEFT JOIN booking_totals ON booking_totals.offer_id = my_offers.id
      `,
      [userId]
    ),
    pool.query(
      `
        WITH day_series AS (
          SELECT generate_series(CURRENT_DATE - INTERVAL '${interval}', CURRENT_DATE, INTERVAL '1 day')::date AS day
        ),
        my_offer_ids AS (
          SELECT id
          FROM offers
          WHERE user_id = $1
            AND ${getActiveOfferClause("offers")}
        )
        SELECT
          day_series.day,
          COALESCE(COUNT(offer_views.id), 0) AS views
        FROM day_series
        LEFT JOIN offer_views
          ON offer_views.offer_id IN (SELECT id FROM my_offer_ids)
         AND offer_views.viewed_at >= day_series.day
         AND offer_views.viewed_at < day_series.day + INTERVAL '1 day'
        GROUP BY day_series.day
        ORDER BY day_series.day ASC
      `,
      [userId]
    ),
    pool.query(
      `
        SELECT
          offers.id,
          offers.title,
          offers.created_at,
          COALESCE(view_totals.total_views, 0) AS total_views,
          COALESCE(view_totals.views_period, 0) AS views_30d,
          COALESCE(booking_totals.active_bookings, 0) AS active_bookings
        FROM offers
        LEFT JOIN (
          SELECT
            offer_id,
            COUNT(*) AS total_views,
            COUNT(*) FILTER (WHERE viewed_at >= CURRENT_DATE - INTERVAL '${interval}') AS views_period
          FROM offer_views
          GROUP BY offer_id
        ) AS view_totals ON view_totals.offer_id = offers.id
        LEFT JOIN (
          SELECT
            offer_id,
            COUNT(*) FILTER (WHERE status IN ('pending', 'confirmed')) AS active_bookings
          FROM bookings
          GROUP BY offer_id
        ) AS booking_totals ON booking_totals.offer_id = offers.id
        WHERE offers.user_id = $1
          AND ${getActiveOfferClause("offers")}
        ORDER BY COALESCE(view_totals.total_views, 0) DESC, COALESCE(booking_totals.active_bookings, 0) DESC, offers.created_at DESC
      `,
      [userId]
    )
  ]);

  const summaryRow = summaryResult.rows[0] || {
    total_offers: 0,
    total_views: 0,
    active_bookings: 0
  };
  const totalViews = Number(summaryRow.total_views || 0);
  const activeBookings = Number(summaryRow.active_bookings || 0);

  return {
    summary: {
      total_offers: Number(summaryRow.total_offers || 0),
      total_views: totalViews,
      active_bookings: activeBookings,
      conversion_rate: totalViews > 0 ? Number(((activeBookings / totalViews) * 100).toFixed(1)) : 0
    },
    chart: chartResult.rows.map((row) => ({
      day: row.day,
      views: Number(row.views || 0)
    })),
    offers: offersResult.rows.map((row) => {
      const offerViews = Number(row.total_views || 0);
      const offerBookings = Number(row.active_bookings || 0);

      return {
        ...row,
        total_views: offerViews,
        views_30d: Number(row.views_30d || 0),
        active_bookings: offerBookings,
        conversion_rate: offerViews > 0 ? Number(((offerBookings / offerViews) * 100).toFixed(1)) : 0
      };
    })
  };
}

async function findProviderDetailByUserId(userId, options = {}) {
  const onlyVerifiedClause = buildPublicProviderVisibilityClause({
    includeUnapproved: options.includeUnapproved === true
  });
  const profileResult = await pool.query(
    `
      SELECT users.id AS user_id, users.name, users.email, users.email_verified_at,
             provider_profiles.phone, provider_profiles.profile_photo_url, provider_profiles.bio,
             provider_profiles.city, provider_profiles.latitude, provider_profiles.longitude,
             provider_profiles.travel_km, provider_profiles.service_area,
             provider_profiles.average_rating, provider_profiles.review_count,
             provider_profiles.credits_balance, provider_profiles.credits_total_earned,
             provider_profiles.verification_status, provider_profiles.verification_method,
             CASE
               WHEN users.phone_verified_at IS NOT NULL
                AND users.phone_verified_number IS NOT NULL
                AND users.phone_verified_number = provider_profiles.phone_normalized
               THEN users.phone_verified_at
               ELSE NULL
             END AS phone_verified_at,
             provider_profiles.company_id_number, provider_profiles.verification_document_url,
             provider_profiles.verification_intro_video_url, provider_profiles.verification_intro_video_mime_type,
             provider_profiles.verification_note, provider_profiles.verification_rejection_reason,
             provider_profiles.verification_requested_at, provider_profiles.verification_reviewed_at,
             provider_profiles.verification_reviewed_by_email, provider_profiles.cancellation_policy,
             provider_profiles.accepts_phone_contact, provider_profiles.accepts_email_contact,
             provider_profiles.slot_duration_minutes, provider_profiles.buffer_minutes,
             provider_profiles.minimum_notice_hours
      FROM users
      JOIN provider_profiles ON provider_profiles.user_id = users.id
      WHERE users.id = $1
        ${onlyVerifiedClause}
    `,
    [userId]
  );

  if (!profileResult.rows[0]) {
    return null;
  }

  const [offers, reviews, weeklyAvailability, blockedRanges] = await Promise.all([
    listOffersByUser(userId),
    listReviewsForProvider(userId),
    listProviderAvailability(userId),
    listProviderBlockedRanges(userId)
  ]);

  return {
    ...profileResult.rows[0],
    email_verified: !isEmailVerificationRequired() || Boolean(profileResult.rows[0].email_verified_at),
    offers,
    reviews,
    weekly_availability: weeklyAvailability,
    blocked_ranges: blockedRanges
  };
}

async function listLeaderboardBarbers(limit = 20) {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 20, 100));
  const visibilityClause = buildPublicProviderVisibilityClause();
  const result = await pool.query(
    `
      WITH ranked_barbers AS (
        SELECT
          users.id AS user_id,
          users.name,
          users.email,
          provider_profiles.profile_photo_url,
          provider_profiles.bio,
          provider_profiles.city,
          provider_profiles.travel_km,
          provider_profiles.service_area,
          COALESCE(provider_profiles.average_rating, 0) AS average_rating,
          COALESCE(provider_profiles.review_count, 0) AS review_count,
          COALESCE(booking_totals.total_cuts, 0) AS total_cuts,
          COALESCE(offer_totals.total_offers, 0) AS total_offers,
          ROW_NUMBER() OVER (
            ORDER BY
              COALESCE(booking_totals.total_cuts, 0) DESC,
              COALESCE(provider_profiles.average_rating, 0) DESC,
              COALESCE(provider_profiles.review_count, 0) DESC,
              users.id ASC
          ) AS leaderboard_rank
        FROM provider_profiles
        JOIN users ON users.id = provider_profiles.user_id
        LEFT JOIN (
          SELECT provider_user_id,
                 COUNT(*) FILTER (WHERE status IN ('confirmed', 'completed')) AS total_cuts
          FROM bookings
          GROUP BY provider_user_id
        ) AS booking_totals ON booking_totals.provider_user_id = provider_profiles.user_id
        LEFT JOIN (
          SELECT user_id, COUNT(*) AS total_offers
          FROM offers
          WHERE ${getActiveOfferClause("offers")}
          GROUP BY user_id
        ) AS offer_totals ON offer_totals.user_id = provider_profiles.user_id
        WHERE 1=1
        ${visibilityClause}
      )
      SELECT *
      FROM ranked_barbers
      ORDER BY leaderboard_rank ASC
      LIMIT $1
    `,
    [safeLimit]
  );

  return result.rows.map((row) =>
    enrichOfferWithBarberRanking({
      ...row,
      is_king: Number(row.leaderboard_rank) === 1
    })
  );
}

async function listBookingsByProvider(providerUserId) {
  const result = await pool.query(
    `
      SELECT bookings.*, offers.title AS offer_title, offers.price AS offer_price, offers.numeric_price, offers.duration_minutes,
             users.name AS client_name, users.email AS client_email,
             EXISTS (
               SELECT 1
               FROM reviews
               WHERE reviews.provider_user_id = bookings.provider_user_id
                 AND reviews.author_user_id = bookings.client_user_id
                 AND (
                   reviews.booking_id = bookings.id
                   OR (reviews.booking_id IS NULL AND reviews.offer_id = bookings.offer_id)
                 )
             ) AS has_review_by_client
      FROM bookings
      JOIN offers ON offers.id = bookings.offer_id
      JOIN users ON users.id = bookings.client_user_id
      WHERE bookings.provider_user_id = $1
      ORDER BY bookings.requested_at ASC, bookings.created_at DESC
    `,
    [providerUserId]
  );

  return result.rows;
}

async function deleteRequest({ requestId, userId }) {
  const result = await pool.query(
    `
      DELETE FROM requests
      WHERE id = $1 AND user_id = $2
      RETURNING id
    `,
    [requestId, userId]
  );

  return result.rows[0] || null;
}

async function deleteOffer({ offerId, userId }) {
  const result = await pool.query(
    `
      DELETE FROM offers
      WHERE id = $1 AND user_id = $2
      RETURNING id
    `,
    [offerId, userId]
  );

  return result.rows[0] || null;
}

async function findProviderOfferForRequestResponse({ offerId, providerUserId }) {
  const result = await pool.query(
    `
      SELECT id, user_id, title, description, price, available_at, city
      FROM offers
      WHERE id = $1 AND user_id = $2
        AND ${getActiveOfferClause("offers")}
    `,
    [offerId, providerUserId]
  );

  return result.rows[0] || null;
}

async function listBookingsByClient(clientUserId) {
  const result = await pool.query(
    `
      SELECT bookings.*, offers.title AS offer_title, offers.price AS offer_price, offers.numeric_price, offers.duration_minutes,
             users.name AS provider_name, users.email AS provider_email,
             EXISTS (
               SELECT 1
               FROM reviews
               WHERE reviews.provider_user_id = bookings.provider_user_id
                 AND reviews.author_user_id = bookings.client_user_id
                 AND (
                   reviews.booking_id = bookings.id
                   OR (reviews.booking_id IS NULL AND reviews.offer_id = bookings.offer_id)
                 )
             ) AS has_review_by_client
      FROM bookings
      JOIN offers ON offers.id = bookings.offer_id
      JOIN users ON users.id = bookings.provider_user_id
      WHERE bookings.client_user_id = $1
      ORDER BY bookings.requested_at ASC, bookings.created_at DESC
    `,
    [clientUserId]
  );

  return result.rows;
}

async function ensureConversationForBooking({ bookingId, userId }) {
  const safeBookingId = Number(bookingId);
  const safeUserId = Number(userId);

  if (!Number.isInteger(safeBookingId) || !Number.isInteger(safeUserId)) {
    return null;
  }

  const result = await pool.query(
    `
      WITH selected_booking AS (
        SELECT id, provider_user_id, client_user_id
        FROM bookings
        WHERE id = $1
          AND status IN ('pending', 'confirmed', 'completed')
          AND (provider_user_id = $2 OR client_user_id = $2)
      )
      INSERT INTO conversations (booking_id, provider_user_id, client_user_id)
      SELECT id, provider_user_id, client_user_id
      FROM selected_booking
      ON CONFLICT (booking_id) DO UPDATE
      SET last_message_at = conversations.last_message_at
      RETURNING *
    `,
    [safeBookingId, safeUserId]
  );

  return result.rows[0] || null;
}

// Konverzace k odpovědi na poptávku. Barber odpoví na poptávku a od té chvíle si
// se zadavatelem můžou psát, aniž by kdokoli zveřejnil telefon nebo e-mail.
async function ensureConversationForRequestResponse({ responseId, userId }) {
  const safeResponseId = Number(responseId);
  const safeUserId = Number(userId);

  if (!Number.isInteger(safeResponseId) || !Number.isInteger(safeUserId)) {
    return null;
  }

  const result = await pool.query(
    `
      WITH selected_response AS (
        SELECT request_responses.id,
               request_responses.provider_user_id,
               requests.user_id AS client_user_id
        FROM request_responses
        JOIN requests ON requests.id = request_responses.request_id
        WHERE request_responses.id = $1
          AND (request_responses.provider_user_id = $2 OR requests.user_id = $2)
      )
      INSERT INTO conversations (request_response_id, provider_user_id, client_user_id)
      SELECT id, provider_user_id, client_user_id
      FROM selected_response
      ON CONFLICT (request_response_id) DO UPDATE
      SET last_message_at = conversations.last_message_at
      RETURNING *
    `,
    [safeResponseId, safeUserId]
  );

  return result.rows[0] || null;
}

async function listConversationsByUser(userId) {
  const safeUserId = Number(userId);

  const result = await pool.query(
    `
      SELECT
        conversations.id,
        conversations.booking_id,
        conversations.provider_user_id,
        conversations.client_user_id,
        conversations.created_at,
        conversations.last_message_at,
        conversations.request_response_id,
        bookings.status AS booking_status,
        bookings.requested_at,
        COALESCE(offers.id, response_offers.id) AS offer_id,
        COALESCE(offers.title, requests.title) AS offer_title,
        counterpart.id AS counterpart_user_id,
        counterpart.name AS counterpart_name,
        counterpart.email AS counterpart_email,
        last_message.body AS last_message_body,
        last_message.created_at AS last_message_created_at,
        COALESCE(unread_totals.unread_count, 0) AS unread_count
      FROM conversations
      LEFT JOIN bookings ON bookings.id = conversations.booking_id
      LEFT JOIN offers ON offers.id = bookings.offer_id
      LEFT JOIN request_responses ON request_responses.id = conversations.request_response_id
      LEFT JOIN requests ON requests.id = request_responses.request_id
      LEFT JOIN offers AS response_offers ON response_offers.id = request_responses.offer_id
      JOIN users AS counterpart
        ON counterpart.id = CASE
          WHEN conversations.provider_user_id = $1 THEN conversations.client_user_id
          ELSE conversations.provider_user_id
        END
      LEFT JOIN LATERAL (
        SELECT body, created_at
        FROM conversation_messages
        WHERE conversation_id = conversations.id
        ORDER BY created_at DESC, id DESC
        LIMIT 1
      ) AS last_message ON true
      LEFT JOIN LATERAL (
        SELECT COUNT(*)::int AS unread_count
        FROM conversation_messages
        WHERE conversation_id = conversations.id
          AND sender_user_id <> $1
          AND read_at IS NULL
      ) AS unread_totals ON true
      WHERE (conversations.provider_user_id = $1 OR conversations.client_user_id = $1)
        AND (
          bookings.status IN ('pending', 'confirmed', 'completed')
          OR request_responses.id IS NOT NULL
        )
      ORDER BY COALESCE(last_message.created_at, conversations.last_message_at, conversations.created_at) DESC, conversations.id DESC
    `,
    [safeUserId]
  );

  return result.rows;
}

async function listMessagesForConversation({ conversationId, userId }) {
  const safeConversationId = Number(conversationId);
  const safeUserId = Number(userId);

  const accessResult = await pool.query(
    `
      SELECT
        conversations.*,
        bookings.status AS booking_status,
        bookings.requested_at,
        COALESCE(offers.id, response_offers.id) AS offer_id,
        COALESCE(offers.title, requests.title) AS offer_title,
        provider.name AS provider_name,
        provider.email AS provider_email,
        client.name AS client_name,
        client.email AS client_email
      FROM conversations
      LEFT JOIN bookings ON bookings.id = conversations.booking_id
      LEFT JOIN offers ON offers.id = bookings.offer_id
      LEFT JOIN request_responses ON request_responses.id = conversations.request_response_id
      LEFT JOIN requests ON requests.id = request_responses.request_id
      LEFT JOIN offers AS response_offers ON response_offers.id = request_responses.offer_id
      JOIN users AS provider ON provider.id = conversations.provider_user_id
      JOIN users AS client ON client.id = conversations.client_user_id
      WHERE conversations.id = $1
        AND (conversations.provider_user_id = $2 OR conversations.client_user_id = $2)
        AND (
          bookings.status IN ('pending', 'confirmed', 'completed')
          OR request_responses.id IS NOT NULL
        )
      LIMIT 1
    `,
    [safeConversationId, safeUserId]
  );

  const conversation = accessResult.rows[0] || null;

  if (!conversation) {
    return null;
  }

  const messagesResult = await pool.query(
    `
      SELECT
        conversation_messages.id,
        conversation_messages.conversation_id,
        conversation_messages.sender_user_id,
        conversation_messages.body,
        conversation_messages.message_type,
        conversation_messages.image_url,
        conversation_messages.image_mime_type,
        conversation_messages.read_at,
        conversation_messages.created_at,
        users.name AS sender_name
      FROM conversation_messages
      JOIN users ON users.id = conversation_messages.sender_user_id
      WHERE conversation_messages.conversation_id = $1
      ORDER BY conversation_messages.created_at ASC, conversation_messages.id ASC
    `,
    [safeConversationId]
  );

  return {
    conversation,
    messages: messagesResult.rows
  };
}

async function createConversationMessage({ conversationId, userId, body, imageUrl, imageMimeType }) {
  const safeConversationId = Number(conversationId);
  const safeUserId = Number(userId);
  const normalizedBody = String(body || "").trim();
  const normalizedImageUrl = String(imageUrl || "").trim();
  const normalizedImageMimeType = String(imageMimeType || "").trim();
  const messageType = normalizedImageUrl
    ? normalizedBody
      ? "mixed"
      : "image"
    : "text";

  if (!Number.isInteger(safeConversationId) || !Number.isInteger(safeUserId) || (!normalizedBody && !normalizedImageUrl)) {
    return null;
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const accessResult = await client.query(
      `
        SELECT conversations.id
        FROM conversations
        LEFT JOIN bookings ON bookings.id = conversations.booking_id
        WHERE conversations.id = $1
          AND (conversations.provider_user_id = $2 OR conversations.client_user_id = $2)
          AND (
            bookings.status IN ('pending', 'confirmed', 'completed')
            OR conversations.request_response_id IS NOT NULL
          )
        FOR UPDATE OF conversations
      `,
      [safeConversationId, safeUserId]
    );

    if (!accessResult.rows[0]) {
      await client.query("ROLLBACK");
      return null;
    }

    const messageResult = await client.query(
      `
        INSERT INTO conversation_messages (
          conversation_id,
          sender_user_id,
          body,
          message_type,
          image_url,
          image_mime_type
        )
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *
      `,
      [
        safeConversationId,
        safeUserId,
        normalizedBody || null,
        messageType,
        normalizedImageUrl || null,
        normalizedImageMimeType || null
      ]
    );

    await client.query(
      `
        UPDATE conversations
        SET last_message_at = CURRENT_TIMESTAMP
        WHERE id = $1
      `,
      [safeConversationId]
    );

    await client.query("COMMIT");
    return messageResult.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function markConversationRead({ conversationId, userId }) {
  const safeConversationId = Number(conversationId);
  const safeUserId = Number(userId);

  const result = await pool.query(
    `
      UPDATE conversation_messages
      SET read_at = CURRENT_TIMESTAMP
      WHERE conversation_id = $1
        AND sender_user_id <> $2
        AND read_at IS NULL
        AND EXISTS (
          SELECT 1
          FROM conversations
          WHERE id = $1
            AND (provider_user_id = $2 OR client_user_id = $2)
        )
      RETURNING id
    `,
    [safeConversationId, safeUserId]
  );

  return result.rowCount;
}

async function updateBookingStatus({ bookingId, providerUserId, status }) {
  const result = await pool.query(
    `
      UPDATE bookings
      SET status = $1
      WHERE id = $2 AND provider_user_id = $3
        AND (
          ($1 = 'confirmed' AND status = 'pending')
          OR ($1 = 'cancelled' AND status IN ('pending', 'confirmed'))
        )
      RETURNING *
    `,
    [status, bookingId, providerUserId]
  );

  return result.rows[0] || null;
}

async function listAdminPayments(limit = 50) {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 50, 200));
  const result = await pool.query(
    `
      SELECT bookings.*,
             offers.title AS offer_title,
             offers.price AS offer_price,
             offers.duration_minutes,
             provider.name AS provider_name,
             provider.email AS provider_email,
             client.name AS client_name,
             client.email AS client_email
      FROM bookings
      JOIN offers ON offers.id = bookings.offer_id
      JOIN users AS provider ON provider.id = bookings.provider_user_id
      JOIN users AS client ON client.id = bookings.client_user_id
      WHERE bookings.payment_status IN ('requires_payment', 'paid', 'failed', 'refunded')
      ORDER BY COALESCE(bookings.paid_at, bookings.payment_expires_at, bookings.created_at) DESC, bookings.id DESC
      LIMIT $1
    `,
    [safeLimit]
  );

  return result.rows;
}

async function refundBookingPaymentByAdmin({
  bookingId,
  refundAmountCents,
  stripePaymentIntentId,
  refundMode,
  refundReason
}) {
  const result = await pool.query(
    `
      UPDATE bookings
      SET payment_status = 'refunded',
          refunded_at = CURRENT_TIMESTAMP,
          refund_amount_cents = $2,
          stripe_payment_intent_id = COALESCE($3, stripe_payment_intent_id),
          refund_mode = $4,
          refund_reason = $5
      WHERE id = $1
        AND payment_status = 'paid'
      RETURNING *
    `,
    [bookingId, refundAmountCents || 0, stripePaymentIntentId || null, refundMode || null, refundReason || null]
  );

  return result.rows[0] || null;
}

// Vrácení stavu, když se refund nepodaří dokončit u platební brány.
async function revertBookingRefund(bookingId) {
  const result = await pool.query(
    `
      UPDATE bookings
      SET payment_status = 'paid',
          refunded_at = NULL,
          refund_amount_cents = 0,
          refund_mode = NULL,
          refund_reason = NULL
      WHERE id = $1
        AND payment_status = 'refunded'
      RETURNING *
    `,
    [bookingId]
  );

  return result.rows[0] || null;
}

async function cancelBookingByClient({ bookingId, clientUserId }) {
  const result = await pool.query(
    `
      UPDATE bookings
      SET status = 'cancelled'
      WHERE id = $1 AND client_user_id = $2 AND status IN ('pending', 'confirmed')
      RETURNING *
    `,
    [bookingId, clientUserId]
  );

  return result.rows[0] || null;
}

async function filterOffers(offers, filters = {}) {
  return offers;
}

module.exports = {
  buildOfferFilters,
  buildRequestFilters,
  cancelBookingByClient,
  createBooking,
  createConversationMessage,
  createBookingIssueReport,
  createOffer,
  createRequest,
  createRequestResponse,
  createReview,
  deleteBookingByIdForClient,
  deleteOffer,
  deleteRequest,
  ensureConversationForBooking,
  ensureConversationForRequestResponse,
  favoriteProviderForUser,
  filterOffers,
  findBookingByIdForClient,
  findOfferById,
  findProviderOfferForRequestResponse,
  findRequestById,
  findProviderDetailByUserId,
  createBookingIfFree,
  hasBookingConflict,
  hasClientProviderBookingAccess,
  listBookingsByClient,
  listBookingsByProvider,
  listConversationsByUser,
  listFavoriteProvidersByUser,
  clearExpiredCheckoutSession,
  findBookingByCheckoutSessionId,
  markBookingPaidByCheckoutSession,
  markBookingPaidByWallet,
  markBookingCompletedByClient,
  markBookingCompletedByProvider,
  listMessagesForConversation,
  listLeaderboardBarbers,
  listOffers,
  listPublicOffersByProvider,
  listOffersByUser,
  listSavedOffersByUser,
  listPopularSearchQueries,
  listRequestResponses,
  getProviderOfferStats,
  getBookingNotificationContext,
  getAdminMarketplaceMetrics,
  getBarberTier,
  getBarberTierLabel,
  clearBookingWalletApplication,
  cleanupExpiredMarketplaceItems,
  expireBookingPayment,
  listBookingsNeedingReminder,
  listBookingsNeedingPaymentExpiration,
  listAdminPayments,
  listRequests,
  listRequestsByUser,
  listReviewsForOffer,
  listReviewsForProvider,
  listOfferBookingSlots,
  normalizeSearchQuery,
  recordOfferView,
  recordRequestView,
  recordSearchQuery,
  replaceOfferMedia,
  replaceProviderAvailability,
  replaceProviderBlockedRanges,
  isOfferSavedByUser,
  isProviderFavoritedByUser,
  saveOfferForUser,
  unsaveOfferForUser,
  unfavoriteProviderForUser,
  updateBookingPaymentSession,
  updateBookingPaymentStatusByProvider,
  markConversationRead,
  markBookingReminderSent,
  searchPublicOffers,
  searchPublicRequests,
  refundBookingPaymentByAdmin,
  revertBookingRefund,
  updateOffer,
  updateRequest,
  updateBookingStatus,
  findCompletedBookingForReview,
  hasCompletedBooking
};
