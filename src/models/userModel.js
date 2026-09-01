const { pool } = require("../db");
const { isEmailVerificationRequired } = require("../utils/emailVerification");
const { isAdminEmail } = require("../utils/admin");

function buildPublicProviderVisibilityClause({ includeUnapproved = false, userAlias = "users", profileAlias = "provider_profiles" } = {}) {
  if (includeUnapproved) {
    return "";
  }

  const clauses = [`${profileAlias}.verification_status = 'approved'`];

  if (isEmailVerificationRequired()) {
    clauses.push(`${userAlias}.email_verified_at IS NOT NULL`);
  }

  return `AND ${clauses.join(" AND ")}`;
}

async function createUser({ name, email, passwordHash, role, client = pool }) {
  const result = await client.query(
    `
      INSERT INTO users (name, email, password_hash, role)
      VALUES ($1, $2, $3, $4)
      RETURNING id, name, email, role, email_verified_at, google_sub, created_at
    `,
    [name, email, passwordHash, role]
  );

  return result.rows[0];
}

async function createGoogleUser({ name, email, passwordHash, googleSub, role = "poptavajici" }) {
  const result = await pool.query(
    `
      INSERT INTO users (name, email, password_hash, role, email_verified_at, google_sub)
      VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP, $5)
      RETURNING id, name, email, role, email_verified_at, google_sub, created_at
    `,
    [name, email, passwordHash, role, googleSub]
  );

  return result.rows[0] || null;
}

async function upsertProviderProfile({
  userId,
  phone,
  phoneNormalized,
  profilePhotoUrl,
  bio,
  city,
  latitude,
  longitude,
  travelKm,
  serviceArea,
  cancellationPolicy,
  acceptsPhoneContact,
  acceptsEmailContact,
  slotDurationMinutes,
  bufferMinutes,
  minimumNoticeHours,
  client = pool
}) {
  const result = await client.query(
    `
      INSERT INTO provider_profiles (
        user_id, phone, phone_normalized, profile_photo_url, bio, city, latitude, longitude, travel_km, service_area,
        cancellation_policy, accepts_phone_contact, accepts_email_contact, slot_duration_minutes, buffer_minutes, minimum_notice_hours
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
      ON CONFLICT (user_id)
      DO UPDATE SET
        phone = EXCLUDED.phone,
        phone_normalized = EXCLUDED.phone_normalized,
        profile_photo_url = EXCLUDED.profile_photo_url,
        bio = EXCLUDED.bio,
        city = EXCLUDED.city,
        latitude = EXCLUDED.latitude,
        longitude = EXCLUDED.longitude,
        travel_km = EXCLUDED.travel_km,
        service_area = EXCLUDED.service_area,
        cancellation_policy = EXCLUDED.cancellation_policy,
        accepts_phone_contact = EXCLUDED.accepts_phone_contact,
        accepts_email_contact = EXCLUDED.accepts_email_contact,
        slot_duration_minutes = EXCLUDED.slot_duration_minutes,
        buffer_minutes = EXCLUDED.buffer_minutes,
        minimum_notice_hours = EXCLUDED.minimum_notice_hours,
        updated_at = CURRENT_TIMESTAMP
      RETURNING *
    `,
    [
      userId,
      phone || null,
      phoneNormalized || null,
      profilePhotoUrl || null,
      bio || null,
      city || null,
      latitude ?? null,
      longitude ?? null,
      travelKm ?? null,
      serviceArea || null,
      cancellationPolicy || null,
      Boolean(acceptsPhoneContact),
      Boolean(acceptsEmailContact),
      Math.max(15, Number(slotDurationMinutes) || 60),
      Math.max(0, Number(bufferMinutes) || 0),
      Math.max(0, Number(minimumNoticeHours) || 0)
    ]
  );

  return result.rows[0];
}

async function findProviderProfileByUserId(userId) {
  const onlyVerifiedClause = buildPublicProviderVisibilityClause();
  return findProviderProfileByUserIdInternal(userId, { includeUnapproved: false, onlyVerifiedClause });
}

async function findProviderProfileByUserIdInternal(userId, options = {}) {
  const onlyVerifiedClause = options.onlyVerifiedClause ?? buildPublicProviderVisibilityClause({
    includeUnapproved: options.includeUnapproved === true
  });
  const result = await pool.query(
    `
      SELECT provider_profiles.*, users.name, users.email
      FROM provider_profiles
      JOIN users ON users.id = provider_profiles.user_id
      WHERE provider_profiles.user_id = $1
        ${onlyVerifiedClause}
    `,
    [userId]
  );
  return result.rows[0] || null;
}

async function findProviderProfileByUserIdForOwner(userId) {
  return findProviderProfileByUserIdInternal(userId, { includeUnapproved: true });
}

async function listProviderProfiles() {
  const visibilityClause = buildPublicProviderVisibilityClause();
  const result = await pool.query(`
    SELECT users.id AS user_id, users.name, users.email, users.email_verified_at,
           provider_profiles.phone, provider_profiles.profile_photo_url,
           provider_profiles.bio, provider_profiles.city, provider_profiles.travel_km,
           provider_profiles.service_area, provider_profiles.average_rating,
           provider_profiles.review_count, provider_profiles.verification_status,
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
           provider_profiles.created_at, provider_profiles.updated_at
    FROM provider_profiles
    JOIN users ON users.id = provider_profiles.user_id
    WHERE 1=1
    ${visibilityClause}
    ORDER BY provider_profiles.updated_at DESC, provider_profiles.created_at DESC
  `);

  return result.rows.map((row) => ({
    ...row,
    email_verified: !isEmailVerificationRequired() || Boolean(row.email_verified_at)
  }));
}

async function findUserByEmail(email) {
  const result = await pool.query("SELECT * FROM users WHERE email = $1", [email]);
  return result.rows[0] || null;
}

async function findUserByGoogleSub(googleSub) {
  const result = await pool.query("SELECT * FROM users WHERE google_sub = $1", [googleSub]);
  return result.rows[0] || null;
}

async function findUserById(id) {
  const result = await pool.query(
    `
      SELECT users.id, users.name, users.email, users.role, users.email_verified_at, users.google_sub, users.created_at,
             users.password_changed_at,
             users.two_factor_secret, users.two_factor_enabled, users.two_factor_enabled_at,
             users.phone_verified_at, users.phone_verified_number,
             COALESCE(provider_profiles.phone, client_profiles.phone) AS phone,
             COALESCE(provider_profiles.phone_normalized, client_profiles.phone_normalized) AS phone_normalized,
             COALESCE(provider_profiles.profile_photo_url, client_profiles.profile_photo_url) AS profile_photo_url,
             COALESCE(provider_profiles.bio, client_profiles.bio) AS bio,
             COALESCE(provider_profiles.city, client_profiles.city) AS city,
             provider_profiles.travel_km,
             provider_profiles.service_area,
             provider_profiles.average_rating,
             provider_profiles.review_count,
             provider_profiles.verification_status,
             provider_profiles.verification_method,
             provider_profiles.company_id_number,
             provider_profiles.verification_document_url,
             provider_profiles.verification_intro_video_url,
             provider_profiles.verification_intro_video_mime_type,
             provider_profiles.verification_note,
             provider_profiles.verification_rejection_reason,
             provider_profiles.verification_requested_at,
             provider_profiles.verification_reviewed_at,
             provider_profiles.verification_reviewed_by_email,
             provider_profiles.cancellation_policy,
             provider_profiles.accepts_phone_contact,
             provider_profiles.accepts_email_contact,
             provider_profiles.slot_duration_minutes,
             provider_profiles.buffer_minutes,
             provider_profiles.minimum_notice_hours
      FROM users
      LEFT JOIN provider_profiles ON provider_profiles.user_id = users.id
      LEFT JOIN client_profiles ON client_profiles.user_id = users.id
      WHERE users.id = $1
    `,
    [id]
  );

  const user = result.rows[0] || null;

  if (!user) {
    return null;
  }

  return {
    ...user,
    is_admin: isAdminEmail(user.email)
  };
}

async function linkGoogleIdentityToUser({ userId, googleSub }) {
  const result = await pool.query(
    `
      UPDATE users
      SET google_sub = $2,
          email_verified_at = COALESCE(email_verified_at, CURRENT_TIMESTAMP)
      WHERE id = $1
      RETURNING *
    `,
    [userId, googleSub]
  );

  return result.rows[0] || null;
}

async function enableUserTwoFactor({ userId, secret }) {
  const result = await pool.query(
    `
      UPDATE users
      SET two_factor_secret = $2,
          two_factor_enabled = true,
          two_factor_enabled_at = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING id, email, two_factor_enabled, two_factor_enabled_at
    `,
    [userId, secret]
  );

  return result.rows[0] || null;
}

async function disableUserTwoFactor(userId) {
  const result = await pool.query(
    `
      UPDATE users
      SET two_factor_secret = NULL,
          two_factor_enabled = false,
          two_factor_enabled_at = NULL
      WHERE id = $1
      RETURNING id, email, two_factor_enabled, two_factor_enabled_at
    `,
    [userId]
  );

  return result.rows[0] || null;
}

async function invalidateActiveEmailVerificationCodes(userId) {
  await pool.query(
    `
      UPDATE email_verification_codes
      SET used_at = CURRENT_TIMESTAMP
      WHERE user_id = $1
        AND used_at IS NULL
        AND expires_at > CURRENT_TIMESTAMP
    `,
    [userId]
  );
}

async function createEmailVerificationCode({ userId, codeHash, expiresAt }) {
  const result = await pool.query(
    `
      INSERT INTO email_verification_codes (user_id, code_hash, expires_at)
      VALUES ($1, $2, $3)
      RETURNING id, user_id, expires_at, created_at
    `,
    [userId, codeHash, expiresAt]
  );

  return result.rows[0];
}

async function invalidateActivePasswordResetTokens(userId) {
  await pool.query(
    `
      UPDATE password_reset_tokens
      SET used_at = CURRENT_TIMESTAMP
      WHERE user_id = $1
        AND used_at IS NULL
        AND expires_at > CURRENT_TIMESTAMP
    `,
    [userId]
  );
}

async function createPasswordResetToken({ userId, tokenHash, expiresAt }) {
  const result = await pool.query(
    `
      INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
      VALUES ($1, $2, $3)
      RETURNING id, user_id, expires_at, created_at
    `,
    [userId, tokenHash, expiresAt]
  );

  return result.rows[0] || null;
}

async function findLatestPasswordResetToken(userId) {
  const result = await pool.query(
    `
      SELECT id, user_id, expires_at, used_at, created_at
      FROM password_reset_tokens
      WHERE user_id = $1
      ORDER BY created_at DESC
      LIMIT 1
    `,
    [userId]
  );

  return result.rows[0] || null;
}

async function findActivePasswordResetTokenByHash(tokenHash) {
  const result = await pool.query(
    `
      SELECT
        password_reset_tokens.id,
        password_reset_tokens.user_id,
        password_reset_tokens.token_hash,
        password_reset_tokens.expires_at,
        password_reset_tokens.two_factor_verified_at,
        password_reset_tokens.used_at,
        password_reset_tokens.created_at,
        users.email,
        users.name,
        users.two_factor_enabled,
        users.two_factor_secret
      FROM password_reset_tokens
      JOIN users ON users.id = password_reset_tokens.user_id
      WHERE password_reset_tokens.token_hash = $1
        AND password_reset_tokens.used_at IS NULL
        AND password_reset_tokens.expires_at > CURRENT_TIMESTAMP
      LIMIT 1
    `,
    [tokenHash]
  );

  return result.rows[0] || null;
}

async function markPasswordResetTwoFactorVerified(tokenHash) {
  const result = await pool.query(
    `
      UPDATE password_reset_tokens
      SET two_factor_verified_at = CURRENT_TIMESTAMP
      WHERE token_hash = $1
        AND used_at IS NULL
        AND expires_at > CURRENT_TIMESTAMP
      RETURNING id, user_id, two_factor_verified_at
    `,
    [tokenHash]
  );

  return result.rows[0] || null;
}

async function consumePasswordResetToken({ tokenHash, passwordHash, requireTwoFactorVerified }) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const tokenResult = await client.query(
      `
        SELECT
          password_reset_tokens.id,
          password_reset_tokens.user_id,
          password_reset_tokens.two_factor_verified_at,
          users.two_factor_enabled
        FROM password_reset_tokens
        JOIN users ON users.id = password_reset_tokens.user_id
        WHERE password_reset_tokens.token_hash = $1
          AND password_reset_tokens.used_at IS NULL
          AND password_reset_tokens.expires_at > CURRENT_TIMESTAMP
        FOR UPDATE
      `,
      [tokenHash]
    );

    const token = tokenResult.rows[0] || null;

    if (!token) {
      await client.query("ROLLBACK");
      return null;
    }

    if (requireTwoFactorVerified && token.two_factor_enabled && !token.two_factor_verified_at) {
      await client.query("ROLLBACK");
      return {
        requiresTwoFactor: true
      };
    }

    await client.query(
      `
        UPDATE users
        SET password_hash = $2,
            password_changed_at = CURRENT_TIMESTAMP
        WHERE id = $1
      `,
      [token.user_id, passwordHash]
    );

    await client.query(
      `
        UPDATE password_reset_tokens
        SET used_at = CURRENT_TIMESTAMP
        WHERE id = $1
      `,
      [token.id]
    );

    await client.query("COMMIT");

    return {
      userId: token.user_id
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function deleteSessionsForUser(userId) {
  const safeUserId = Number(userId);

  if (!Number.isInteger(safeUserId)) {
    return 0;
  }

  try {
    const result = await pool.query(
      "DELETE FROM user_sessions WHERE sess->>'userId' = $1",
      [String(safeUserId)]
    );

    return result.rowCount;
  } catch (_) {
    // Session store nemusí být v Postgresu (SESSION_STORE=memory) — reset hesla
    // kvůli tomu nesmí selhat.
    return 0;
  }
}

async function invalidateActivePhoneVerificationCodes(userId) {
  await pool.query(
    `
      UPDATE phone_verification_codes
      SET used_at = CURRENT_TIMESTAMP
      WHERE user_id = $1
        AND used_at IS NULL
        AND expires_at > CURRENT_TIMESTAMP
    `,
    [userId]
  );
}

async function createPhoneVerificationCode({ userId, phoneNormalized, codeHash, expiresAt }) {
  const result = await pool.query(
    `
      INSERT INTO phone_verification_codes (user_id, phone_normalized, code_hash, expires_at)
      VALUES ($1, $2, $3, $4)
      RETURNING id, user_id, phone_normalized, expires_at, created_at
    `,
    [userId, phoneNormalized, codeHash, expiresAt]
  );

  return result.rows[0] || null;
}

async function findLatestPhoneVerificationCode(userId) {
  const result = await pool.query(
    `
      SELECT id, user_id, phone_normalized, expires_at, used_at, created_at
      FROM phone_verification_codes
      WHERE user_id = $1
      ORDER BY created_at DESC
      LIMIT 1
    `,
    [userId]
  );

  return result.rows[0] || null;
}

async function consumePhoneVerificationCode({ userId, phoneNormalized, codeHash }) {
  const result = await pool.query(
    `
      WITH matched AS (
        SELECT id
        FROM phone_verification_codes
        WHERE user_id = $1
          AND phone_normalized = $2
          AND code_hash = $3
          AND used_at IS NULL
          AND expires_at > CURRENT_TIMESTAMP
        ORDER BY created_at DESC
        LIMIT 1
      )
      UPDATE phone_verification_codes
      SET used_at = CURRENT_TIMESTAMP
      WHERE id IN (SELECT id FROM matched)
      RETURNING id, user_id, phone_normalized, expires_at, used_at, created_at
    `,
    [userId, phoneNormalized, codeHash]
  );

  return result.rows[0] || null;
}

async function markUserPhoneVerified({ userId, phoneNormalized }) {
  const result = await pool.query(
    `
      UPDATE users
      SET phone_verified_at = CURRENT_TIMESTAMP,
          phone_verified_number = $2
      WHERE id = $1
      RETURNING id, phone_verified_at, phone_verified_number
    `,
    [userId, phoneNormalized]
  );

  return result.rows[0] || null;
}

async function clearUserPhoneVerification(userId) {
  const result = await pool.query(
    `
      UPDATE users
      SET phone_verified_at = NULL,
          phone_verified_number = NULL
      WHERE id = $1
      RETURNING id, phone_verified_at, phone_verified_number
    `,
    [userId]
  );

  return result.rows[0] || null;
}

async function findLatestEmailVerificationCode(userId) {
  const result = await pool.query(
    `
      SELECT id, user_id, expires_at, used_at, created_at
      FROM email_verification_codes
      WHERE user_id = $1
      ORDER BY created_at DESC
      LIMIT 1
    `,
    [userId]
  );

  return result.rows[0] || null;
}

async function consumeEmailVerificationCode({ userId, codeHash }) {
  const result = await pool.query(
    `
      WITH matched AS (
        SELECT id
        FROM email_verification_codes
        WHERE user_id = $1
          AND code_hash = $2
          AND used_at IS NULL
          AND expires_at > CURRENT_TIMESTAMP
        ORDER BY created_at DESC
        LIMIT 1
      )
      UPDATE email_verification_codes
      SET used_at = CURRENT_TIMESTAMP
      WHERE id IN (SELECT id FROM matched)
      RETURNING id, user_id, expires_at, used_at, created_at
    `,
    [userId, codeHash]
  );

  return result.rows[0] || null;
}

async function markUserEmailVerified(userId) {
  const result = await pool.query(
    `
      UPDATE users
      SET email_verified_at = COALESCE(email_verified_at, CURRENT_TIMESTAMP)
      WHERE id = $1
      RETURNING id, name, email, role, email_verified_at, created_at
    `,
    [userId]
  );

  return result.rows[0] || null;
}

async function upsertClientProfile({ userId, phone, phoneNormalized, profilePhotoUrl, bio, city }) {
  const result = await pool.query(
    `
      INSERT INTO client_profiles (user_id, phone, phone_normalized, profile_photo_url, bio, city)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (user_id)
      DO UPDATE SET
        phone = EXCLUDED.phone,
        phone_normalized = EXCLUDED.phone_normalized,
        profile_photo_url = EXCLUDED.profile_photo_url,
        bio = EXCLUDED.bio,
        city = EXCLUDED.city,
        updated_at = CURRENT_TIMESTAMP
      RETURNING *
    `,
    [userId, phone || null, phoneNormalized || null, profilePhotoUrl || null, bio || null, city || null]
  );
  return result.rows[0];
}

async function findClientProfileByUserId(userId) {
  const result = await pool.query(
    `
      SELECT client_profiles.*, users.name, users.email
      FROM client_profiles
      JOIN users ON users.id = client_profiles.user_id
      WHERE client_profiles.user_id = $1
    `,
    [userId]
  );
  return result.rows[0] || null;
}

async function listClientWalletTransactions(userId, limit = 20) {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 20, 100));
  const result = await pool.query(
    `
      SELECT client_wallet_transactions.*,
             offers.id AS offer_id,
             offers.title AS offer_title
      FROM client_wallet_transactions
      LEFT JOIN bookings ON bookings.id = client_wallet_transactions.booking_id
      LEFT JOIN offers ON offers.id = bookings.offer_id
      WHERE client_wallet_transactions.client_user_id = $1
      ORDER BY client_wallet_transactions.created_at DESC, client_wallet_transactions.id DESC
      LIMIT $2
    `,
    [userId, safeLimit]
  );

  return result.rows;
}

async function listWalletTransactionsByBookingId(bookingId) {
  const result = await pool.query(
    `
      SELECT client_wallet_transactions.*,
             offers.title AS offer_title,
             users.name AS client_name,
             users.email AS client_email
      FROM client_wallet_transactions
      JOIN users ON users.id = client_wallet_transactions.client_user_id
      LEFT JOIN bookings ON bookings.id = client_wallet_transactions.booking_id
      LEFT JOIN offers ON offers.id = bookings.offer_id
      WHERE client_wallet_transactions.booking_id = $1
      ORDER BY client_wallet_transactions.created_at ASC, client_wallet_transactions.id ASC
    `,
    [bookingId]
  );

  return result.rows;
}

async function creditClientWallet({
  clientUserId,
  bookingId = null,
  amountCents,
  reason,
  note = ""
}) {
  const safeAmount = Math.max(0, Number(amountCents) || 0);
  if (!safeAmount) {
    return null;
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(
      `
        INSERT INTO client_wallet_transactions (
          client_user_id, booking_id, direction, amount_cents, reason, note
        )
        VALUES ($1, $2, 'credit', $3, $4, $5)
      `,
      [clientUserId, bookingId || null, safeAmount, reason, note || null]
    );

    const result = await client.query(
      `
        INSERT INTO client_profiles (user_id, wallet_balance_cents, wallet_total_refunded_cents)
        VALUES ($1, $2, $2)
        ON CONFLICT (user_id)
        DO UPDATE SET
          wallet_balance_cents = client_profiles.wallet_balance_cents + $2,
          wallet_total_refunded_cents = client_profiles.wallet_total_refunded_cents + $2,
          updated_at = CURRENT_TIMESTAMP
        RETURNING *
      `,
      [clientUserId, safeAmount]
    );

    await client.query("COMMIT");
    return result.rows[0] || null;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function consumeClientWalletBalance({
  clientUserId,
  bookingId = null,
  amountCents,
  reason,
  note = ""
}) {
  const safeAmount = Math.max(0, Number(amountCents) || 0);
  if (!safeAmount) {
    return null;
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const profileResult = await client.query(
      `
        SELECT *
        FROM client_profiles
        WHERE user_id = $1
        FOR UPDATE
      `,
      [clientUserId]
    );

    const profile = profileResult.rows[0];

    if (!profile || Number(profile.wallet_balance_cents || 0) < safeAmount) {
      await client.query("ROLLBACK");
      return null;
    }

    await client.query(
      `
        INSERT INTO client_wallet_transactions (
          client_user_id, booking_id, direction, amount_cents, reason, note
        )
        VALUES ($1, $2, 'debit', $3, $4, $5)
      `,
      [clientUserId, bookingId || null, safeAmount, reason, note || null]
    );

    const result = await client.query(
      `
        UPDATE client_profiles
        SET wallet_balance_cents = wallet_balance_cents - $2,
            updated_at = CURRENT_TIMESTAMP
        WHERE user_id = $1
        RETURNING *
      `,
      [clientUserId, safeAmount]
    );

    await client.query("COMMIT");
    return result.rows[0] || null;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function restoreClientWalletBalance({
  clientUserId,
  bookingId = null,
  amountCents,
  reason,
  note = ""
}) {
  return creditClientWallet({
    clientUserId,
    bookingId,
    amountCents,
    reason,
    note
  });
}

async function submitProviderVerificationRequest({
  userId,
  verificationMethod,
  companyIdNumber,
  verificationDocumentUrl,
  verificationIntroVideoUrl,
  verificationIntroVideoMimeType,
  verificationNote
}) {
  const result = await pool.query(
    `
      UPDATE provider_profiles
      SET verification_status = 'pending_review',
          verification_method = $2,
          company_id_number = $3,
          verification_document_url = $4,
          verification_intro_video_url = $5,
          verification_intro_video_mime_type = $6,
          verification_note = $7,
          verification_rejection_reason = NULL,
          verification_requested_at = CURRENT_TIMESTAMP,
          verification_reviewed_at = NULL,
          verification_reviewed_by_email = NULL,
          updated_at = CURRENT_TIMESTAMP
      WHERE user_id = $1
      RETURNING *
    `,
    [
      userId,
      verificationMethod,
      companyIdNumber || null,
      verificationDocumentUrl || null,
      verificationIntroVideoUrl || null,
      verificationIntroVideoMimeType || null,
      verificationNote || null
    ]
  );

  return result.rows[0] || null;
}

async function listProviderVerificationRequests() {
  const result = await pool.query(
    `
      SELECT users.id AS user_id, users.name, users.email,
             provider_profiles.phone, provider_profiles.profile_photo_url, provider_profiles.bio,
             provider_profiles.city, provider_profiles.travel_km, provider_profiles.service_area,
             provider_profiles.average_rating, provider_profiles.review_count,
             provider_profiles.verification_status, provider_profiles.verification_method,
             provider_profiles.company_id_number, provider_profiles.verification_document_url,
             provider_profiles.verification_intro_video_url, provider_profiles.verification_intro_video_mime_type,
             provider_profiles.verification_note, provider_profiles.verification_rejection_reason,
             provider_profiles.verification_requested_at, provider_profiles.verification_reviewed_at,
             provider_profiles.verification_reviewed_by_email,
             provider_profiles.created_at, provider_profiles.updated_at
      FROM provider_profiles
      JOIN users ON users.id = provider_profiles.user_id
      WHERE provider_profiles.verification_status IN ('pending_review', 'approved', 'rejected')
      ORDER BY
        CASE provider_profiles.verification_status
          WHEN 'pending_review' THEN 0
          WHEN 'rejected' THEN 1
          ELSE 2
        END,
        provider_profiles.verification_requested_at DESC NULLS LAST,
        provider_profiles.updated_at DESC
    `
  );

  return result.rows;
}

async function reviewProviderVerificationRequest({ userId, status, rejectionReason, reviewedByEmail }) {
  const result = await pool.query(
    `
      UPDATE provider_profiles
      SET verification_status = $2,
          verification_rejection_reason = $3,
          verification_reviewed_at = CURRENT_TIMESTAMP,
          verification_reviewed_by_email = $4,
          updated_at = CURRENT_TIMESTAMP
      WHERE user_id = $1
      RETURNING *
    `,
    [userId, status, rejectionReason || null, reviewedByEmail || null]
  );

  return result.rows[0] || null;
}

module.exports = {
  buildPublicProviderVisibilityClause,
  clearUserPhoneVerification,
  consumePasswordResetToken,
  consumeClientWalletBalance,
  creditClientWallet,
  createGoogleUser,
  deleteSessionsForUser,
  createPasswordResetToken,
  createUser,
  createEmailVerificationCode,
  createPhoneVerificationCode,
  disableUserTwoFactor,
  enableUserTwoFactor,
  findClientProfileByUserId,
  findLatestEmailVerificationCode,
  findLatestPasswordResetToken,
  findLatestPhoneVerificationCode,
  findActivePasswordResetTokenByHash,
  findProviderProfileByUserId,
  findProviderProfileByUserIdForOwner,
  findUserByEmail,
  findUserByGoogleSub,
  findUserById,
  invalidateActiveEmailVerificationCodes,
  invalidateActivePasswordResetTokens,
  invalidateActivePhoneVerificationCodes,
  linkGoogleIdentityToUser,
  listClientWalletTransactions,
  listWalletTransactionsByBookingId,
  listProviderVerificationRequests,
  listProviderProfiles,
  markPasswordResetTwoFactorVerified,
  markUserEmailVerified,
  markUserPhoneVerified,
  consumeEmailVerificationCode,
  consumePhoneVerificationCode,
  reviewProviderVerificationRequest,
  restoreClientWalletBalance,
  submitProviderVerificationRequest,
  upsertClientProfile,
  upsertProviderProfile
};
