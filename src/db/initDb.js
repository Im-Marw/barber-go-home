// Zóna se musí přibít jako úplně první, ještě před jakoukoli prací s Date.
require("../config/timezone");
const bcrypt = require("bcryptjs");
const { pool } = require("./index");

const MARKET_REQUEST_TTL_DAYS = Math.min(
  Math.max(Number.parseInt(process.env.MARKET_REQUEST_TTL_DAYS || "14", 10) || 14, 1),
  90
);

async function backfillLegacyProviderProfiles() {
  await pool.query(`
    INSERT INTO provider_profiles (
      user_id,
      verification_status,
      verification_reviewed_at,
      verification_reviewed_by_email
    )
    SELECT DISTINCT
      offers.user_id,
      'approved',
      CURRENT_TIMESTAMP,
      'system-migration'
    FROM offers
    LEFT JOIN provider_profiles ON provider_profiles.user_id = offers.user_id
    WHERE provider_profiles.user_id IS NULL;
  `);

  await pool.query(`
    UPDATE provider_profiles
    SET verification_status = 'approved',
        verification_reviewed_at = COALESCE(verification_reviewed_at, CURRENT_TIMESTAMP),
        verification_reviewed_by_email = COALESCE(verification_reviewed_by_email, 'system-migration'),
        updated_at = CURRENT_TIMESTAMP
    WHERE verification_status = 'not_requested'
      AND verification_requested_at IS NULL
      AND EXISTS (
        SELECT 1
        FROM offers
        WHERE offers.user_id = provider_profiles.user_id
      );
  `);
}

async function seedDemoDataIfEmpty() {
  const shouldSeed =
    process.env.SEED_DEMO_DATA === "true"
    || (
      process.env.SEED_DEMO_DATA !== "false"
      && process.env.NODE_ENV !== "production"
    );

  if (!shouldSeed) {
    return;
  }

  const [usersCountResult, offersCountResult, requestsCountResult] = await Promise.all([
    pool.query("SELECT COUNT(*)::int AS count FROM users"),
    pool.query("SELECT COUNT(*)::int AS count FROM offers"),
    pool.query("SELECT COUNT(*)::int AS count FROM requests")
  ]);

  const hasUsers = usersCountResult.rows[0]?.count > 0;
  const hasOffers = offersCountResult.rows[0]?.count > 0;
  const hasRequests = requestsCountResult.rows[0]?.count > 0;

  if (hasUsers || hasOffers || hasRequests) {
    return;
  }

  await pool.query("BEGIN");

  try {
    const demoPasswordHash = await bcrypt.hash("demo12345", 10);

    const barberOne = await pool.query(
      `
        INSERT INTO users (name, email, password_hash, role, email_verified_at)
        VALUES ($1, $2, $3, 'nabizejici', CURRENT_TIMESTAMP)
        RETURNING id
      `,
      ["Matias Barber", "demo.barber1@barber-market.local", demoPasswordHash]
    );

    const barberTwo = await pool.query(
      `
        INSERT INTO users (name, email, password_hash, role, email_verified_at)
        VALUES ($1, $2, $3, 'nabizejici', CURRENT_TIMESTAMP)
        RETURNING id
      `,
      ["Studio Fade Praha", "demo.barber2@barber-market.local", demoPasswordHash]
    );

    const clientOne = await pool.query(
      `
        INSERT INTO users (name, email, password_hash, role, email_verified_at)
        VALUES ($1, $2, $3, 'poptavajici', CURRENT_TIMESTAMP)
        RETURNING id
      `,
      ["Demo Klient", "demo.client@barber-market.local", demoPasswordHash]
    );

    const barberOneId = barberOne.rows[0].id;
    const barberTwoId = barberTwo.rows[0].id;
    const clientOneId = clientOne.rows[0].id;

    await pool.query(
      `
        INSERT INTO provider_profiles (
          user_id,
          phone,
          bio,
          city,
          travel_km,
          service_area,
          average_rating,
          review_count,
          verification_status,
          verification_reviewed_at,
          verification_reviewed_by_email
        )
        VALUES
          ($1, $2, $3, $4, $5, $6, 4.9, 18, 'approved', CURRENT_TIMESTAMP, 'system-seed'),
          ($7, $8, $9, $10, $11, $12, 4.7, 11, 'approved', CURRENT_TIMESTAMP, 'system-seed')
      `,
      [
        barberOneId,
        "+420 777 111 222",
        "Mobilní barber pro fade střihy, vousy a večerní styling.",
        "Brno",
        25,
        "Brno a okolí",
        barberTwoId,
        "+420 777 333 444",
        "Studio zaměřené na skin fade, contour a precizní vousy.",
        "Praha",
        10,
        "Praha 1-9"
      ]
    );

    await pool.query(
      `
        INSERT INTO client_profiles (user_id, phone, bio, city)
        VALUES ($1, $2, $3, $4)
      `,
      [clientOneId, "+420 777 555 666", "Hledám pravidelného barbera na střih i vousy.", "Brno"]
    );

    const offersResult = await pool.query(
      `
        INSERT INTO offers (
          user_id,
          title,
          description,
          price,
          numeric_price,
          client_type,
          available_at,
          city,
          latitude,
          longitude
        )
        VALUES
          ($1, 'Skin fade + vousy', 'Kompletní střih včetně úpravy vousů a finálního stylingu.', '890', 890, 'male', CURRENT_TIMESTAMP + INTERVAL '2 day', 'Brno', 49.195061, 16.606836),
          ($2, 'VIP domácí barber servis', 'Příjezd za klientem, prémiová péče a klidnější rezervace večer.', '1490', 1490, 'both', CURRENT_TIMESTAMP + INTERVAL '3 day', 'Praha', 50.075539, 14.437800),
          ($1, 'Rychlý fresh cut', 'Expresní kontury, line-up a rychlý refresh mezi většími střihy.', '490', 490, 'male', CURRENT_TIMESTAMP + INTERVAL '1 day', 'Brno', 49.195061, 16.606836)
        RETURNING id, user_id
      `,
      [barberOneId, barberTwoId]
    );

    const primaryOfferId = offersResult.rows[0].id;

    await pool.query(
      `
        INSERT INTO requests (user_id, title, description, budget)
        VALUES
          ($1, 'Hledám barbera na svatbu', 'Potřebuji střih a vousy den před svatbou, ideálně Brno-střed.', '1500 Kč'),
          ($1, 'Pravidelný fade každé 2 týdny', 'Sháním spolehlivého barbera v Brně na dlouhodobou spolupráci.', '800 Kč')
      `,
      [clientOneId]
    );

    await pool.query(
      `
        INSERT INTO reviews (provider_user_id, author_user_id, offer_id, rating, comment)
        VALUES
          ($1, $2, $3, 5, 'Skvělý fade, přesný čas a super přístup.'),
          ($4, $2, NULL, 4, 'Výborná komunikace a pečlivé vousy.')
      `,
      [barberOneId, clientOneId, primaryOfferId, barberTwoId]
    );

    await pool.query(
      `
        INSERT INTO bookings (offer_id, provider_user_id, client_user_id, requested_at, note, status)
        VALUES
          ($1, $2, $3, CURRENT_TIMESTAMP + INTERVAL '2 day', 'Demo rezervace pro přehled dashboardu.', 'confirmed')
      `,
      [primaryOfferId, barberOneId, clientOneId]
    );

    await pool.query("COMMIT");
  } catch (error) {
    await pool.query("ROLLBACK");
    throw error;
  }
}

// Sloupce typu TIMESTAMP nenesou zónu: zapisovaly se v UTC, ale ovladač je četl zpátky
// jako lokální čas, takže se každý údaj vracel posunutý. TIMESTAMPTZ drží absolutní
// okamžik a tenhle rozpad odstraňuje. Migrace je idempotentní — už převedené sloupce
// v information_schema nevyjdou.
const LOCAL_TIME_COLUMNS = new Set([
  // Jediný sloupec, do kterého se ukládal surový řetězec z formuláře, tedy pražský
  // čas. Ostatní držely UTC.
  "offers.available_at"
]);

// Tabulku si spravuje connect-pg-simple, do jejího schématu nesaháme.
const SKIPPED_TIMESTAMP_TABLES = new Set(["user_sessions"]);

async function migrateTimestampsToTimestamptz() {
  const result = await pool.query(`
    SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND data_type = 'timestamp without time zone'
    ORDER BY table_name, column_name
  `);

  let migrated = 0;

  for (const { table_name: table, column_name: column } of result.rows) {
    if (SKIPPED_TIMESTAMP_TABLES.has(table)) {
      continue;
    }

    const sourceZone = LOCAL_TIME_COLUMNS.has(`${table}.${column}`) ? "Europe/Prague" : "UTC";

    await pool.query(`
      ALTER TABLE "${table}"
      ALTER COLUMN "${column}" TYPE TIMESTAMPTZ
      USING "${column}" AT TIME ZONE '${sourceZone}'
    `);

    migrated += 1;
  }

  if (migrated > 0) {
    console.log(`Migrated ${migrated} timestamp columns to TIMESTAMPTZ.`);
  }
}

async function initDb({ closePool = true } = {}) {
  await pool.query(`
    CREATE EXTENSION IF NOT EXISTS unaccent;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      email VARCHAR(255) NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role VARCHAR(20) NOT NULL CHECK (role IN ('poptavajici', 'nabizejici')),
      email_verified_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    ALTER TABLE users
    ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMP;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS requests (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title VARCHAR(180) NOT NULL,
      description TEXT NOT NULL,
      budget VARCHAR(120),
      expires_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS offers (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title VARCHAR(180) NOT NULL,
      description TEXT NOT NULL,
      price VARCHAR(120),
      numeric_price NUMERIC(10, 2),
      service_category VARCHAR(40),
      duration_minutes INTEGER,
      price_details TEXT,
      client_type VARCHAR(10) DEFAULT 'both' CHECK (client_type IN ('male', 'female', 'both')),
      available_at TIMESTAMP,
      city VARCHAR(120),
      latitude NUMERIC(9, 6),
      longitude NUMERIC(9, 6),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS offer_media (
      id SERIAL PRIMARY KEY,
      offer_id INTEGER NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
      media_type VARCHAR(10) NOT NULL CHECK (media_type IN ('image', 'video')),
      file_url TEXT NOT NULL,
      mime_type VARCHAR(120),
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS provider_profiles (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      phone VARCHAR(40),
      profile_photo_url TEXT,
      bio TEXT,
      city VARCHAR(120),
      latitude NUMERIC(9, 6),
      longitude NUMERIC(9, 6),
      travel_km INTEGER,
      service_area TEXT,
      average_rating NUMERIC(3, 2) DEFAULT 0,
      review_count INTEGER DEFAULT 0,
      verification_status VARCHAR(20) NOT NULL DEFAULT 'not_requested' CHECK (verification_status IN ('not_requested', 'pending_review', 'approved', 'rejected')),
      verification_method VARCHAR(20) CHECK (verification_method IN ('ico', 'certificate', 'school')),
      company_id_number VARCHAR(16),
      verification_document_url TEXT,
      verification_intro_video_url TEXT,
      verification_intro_video_mime_type VARCHAR(120),
      verification_note TEXT,
      verification_rejection_reason TEXT,
      verification_requested_at TIMESTAMP,
      verification_reviewed_at TIMESTAMP,
      verification_reviewed_by_email VARCHAR(255),
      cancellation_policy TEXT,
      accepts_phone_contact BOOLEAN NOT NULL DEFAULT false,
      accepts_email_contact BOOLEAN NOT NULL DEFAULT false,
      slot_duration_minutes INTEGER NOT NULL DEFAULT 60,
      buffer_minutes INTEGER NOT NULL DEFAULT 0,
      minimum_notice_hours INTEGER NOT NULL DEFAULT 2,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS provider_availability (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
      start_time VARCHAR(5) NOT NULL,
      end_time VARCHAR(5) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS provider_blocked_ranges (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      starts_at TIMESTAMP NOT NULL,
      ends_at TIMESTAMP NOT NULL,
      reason TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS reviews (
      id SERIAL PRIMARY KEY,
      provider_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      author_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      offer_id INTEGER REFERENCES offers(id) ON DELETE SET NULL,
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      comment TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    ALTER TABLE reviews
    ALTER COLUMN comment DROP NOT NULL;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS bookings (
      id SERIAL PRIMARY KEY,
      offer_id INTEGER NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
      provider_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      client_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      requested_at TIMESTAMP NOT NULL,
      note TEXT,
      status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'completed', 'cancelled')),
      provider_completed_at TIMESTAMP,
      client_completed_at TIMESTAMP,
      completed_at TIMESTAMP,
      credited_amount NUMERIC(10, 2) DEFAULT 0,
      credit_awarded_at TIMESTAMP,
      payment_status VARCHAR(20) NOT NULL DEFAULT 'not_required',
      deposit_amount_cents INTEGER NOT NULL DEFAULT 0,
      wallet_applied_cents INTEGER NOT NULL DEFAULT 0,
      stripe_checkout_session_id VARCHAR(255),
      stripe_payment_intent_id VARCHAR(255),
      paid_at TIMESTAMP,
      payment_required_at TIMESTAMP,
      payment_expires_at TIMESTAMP,
      refunded_at TIMESTAMP,
      refund_amount_cents INTEGER NOT NULL DEFAULT 0,
      refund_mode VARCHAR(20),
      refund_reason TEXT,
      provider_reminder_sent_at TIMESTAMP,
      client_reminder_sent_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS booking_issue_reports (
      id SERIAL PRIMARY KEY,
      booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
      reporter_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      details TEXT NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id SERIAL PRIMARY KEY,
      admin_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      admin_email VARCHAR(255),
      action_type VARCHAR(80) NOT NULL,
      target_type VARCHAR(80) NOT NULL,
      target_id INTEGER,
      metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS conversations (
      id SERIAL PRIMARY KEY,
      booking_id INTEGER NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
      provider_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      client_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      last_message_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS conversation_messages (
      id SERIAL PRIMARY KEY,
      conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      sender_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT,
      message_type VARCHAR(20) NOT NULL DEFAULT 'text',
      image_url TEXT,
      image_mime_type VARCHAR(120),
      read_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS popular_searches (
      id SERIAL PRIMARY KEY,
      query_text VARCHAR(120) NOT NULL,
      normalized_query VARCHAR(120) NOT NULL UNIQUE,
      search_count INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS offer_views (
      id SERIAL PRIMARY KEY,
      offer_id INTEGER NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
      viewer_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      session_id VARCHAR(255),
      viewed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS request_views (
      id SERIAL PRIMARY KEY,
      request_id INTEGER NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
      viewer_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      session_id VARCHAR(255),
      viewed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS request_responses (
      id SERIAL PRIMARY KEY,
      request_id INTEGER NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
      offer_id INTEGER NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
      provider_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      message TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS favorite_providers (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (user_id, provider_user_id)
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS saved_offers (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      offer_id INTEGER NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (user_id, offer_id)
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS email_verification_codes (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      code_hash TEXT NOT NULL,
      expires_at TIMESTAMP NOT NULL,
      used_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL,
      expires_at TIMESTAMP NOT NULL,
      two_factor_verified_at TIMESTAMP,
      used_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMP;
  `);
  await pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub VARCHAR(255);
  `);
  await pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS two_factor_secret TEXT;
  `);
  await pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS two_factor_enabled BOOLEAN NOT NULL DEFAULT false;
  `);
  await pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS two_factor_enabled_at TIMESTAMP;
  `);
  await pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMP;
  `);
  await pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_verified_number VARCHAR(40);
  `);

  await pool.query(`
    ALTER TABLE offers ADD COLUMN IF NOT EXISTS numeric_price NUMERIC(10, 2);
  `);
  await pool.query(`
    ALTER TABLE offers ADD COLUMN IF NOT EXISTS service_category VARCHAR(40);
  `);
  await pool.query(`
    ALTER TABLE offers ADD COLUMN IF NOT EXISTS duration_minutes INTEGER;
  `);
  await pool.query(`
    ALTER TABLE offers ADD COLUMN IF NOT EXISTS price_details TEXT;
  `);
  await pool.query(`
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS provider_completed_at TIMESTAMP;
  `);
  await pool.query(`
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS client_completed_at TIMESTAMP;
  `);
  await pool.query(`
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS completed_at TIMESTAMP;
  `);
  await pool.query(`
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS credited_amount NUMERIC(10, 2) DEFAULT 0;
  `);
  await pool.query(`
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS credit_awarded_at TIMESTAMP;
  `);
  await pool.query(`
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS payment_status VARCHAR(20) NOT NULL DEFAULT 'not_required';
  `);
  await pool.query(`
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS deposit_amount_cents INTEGER NOT NULL DEFAULT 0;
  `);
  await pool.query(`
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS wallet_applied_cents INTEGER NOT NULL DEFAULT 0;
  `);
  await pool.query(`
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS stripe_checkout_session_id VARCHAR(255);
  `);
  await pool.query(`
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS stripe_payment_intent_id VARCHAR(255);
  `);
  await pool.query(`
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS paid_at TIMESTAMP;
  `);
  await pool.query(`
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS payment_required_at TIMESTAMP;
  `);
  await pool.query(`
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS payment_expires_at TIMESTAMP;
  `);
  await pool.query(`
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS refunded_at TIMESTAMP;
  `);
  await pool.query(`
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS refund_amount_cents INTEGER NOT NULL DEFAULT 0;
  `);
  await pool.query(`
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS refund_mode VARCHAR(20);
  `);
  await pool.query(`
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS refund_reason TEXT;
  `);
  await pool.query(`
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS provider_reminder_sent_at TIMESTAMP;
  `);
  await pool.query(`
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS client_reminder_sent_at TIMESTAMP;
  `);
  await pool.query(`
    ALTER TABLE conversation_messages ADD COLUMN IF NOT EXISTS message_type VARCHAR(20) NOT NULL DEFAULT 'text';
  `);
  await pool.query(`
    ALTER TABLE conversation_messages ADD COLUMN IF NOT EXISTS image_url TEXT;
  `);
  await pool.query(`
    ALTER TABLE conversation_messages ADD COLUMN IF NOT EXISTS image_mime_type VARCHAR(120);
  `);
  await pool.query(`
    ALTER TABLE conversation_messages ALTER COLUMN body DROP NOT NULL;
  `);
  await pool.query(`
    ALTER TABLE conversation_messages DROP CONSTRAINT IF EXISTS conversation_messages_message_type_check;
  `);
  await pool.query(`
    DO $$
    BEGIN
      ALTER TABLE conversation_messages
      ADD CONSTRAINT conversation_messages_message_type_check
      CHECK (message_type IN ('text', 'image', 'mixed'));
    EXCEPTION
      WHEN duplicate_object THEN NULL;
    END
    $$;
  `);
  await pool.query(`
    ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_status_check;
  `);
  await pool.query(`
    DO $$
    BEGIN
      ALTER TABLE bookings
      ADD CONSTRAINT bookings_status_check
      CHECK (status IN ('pending', 'confirmed', 'completed', 'cancelled'));
    EXCEPTION
      WHEN duplicate_object THEN NULL;
    END
    $$;
  `);
  await pool.query(`
    ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_payment_status_check;
  `);
  await pool.query(`
    DO $$
    BEGIN
      ALTER TABLE bookings
      ADD CONSTRAINT bookings_payment_status_check
      CHECK (payment_status IN ('not_required', 'requires_payment', 'paid', 'failed', 'refunded'));
    EXCEPTION
      WHEN duplicate_object THEN NULL;
    END
    $$;
  `);
  await pool.query(`
    ALTER TABLE offers ADD COLUMN IF NOT EXISTS client_type VARCHAR(10) DEFAULT 'both';
  `);
  await pool.query(`
    ALTER TABLE requests ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP;
  `);
  await pool.query(`
    UPDATE requests
    SET expires_at = created_at + INTERVAL '${MARKET_REQUEST_TTL_DAYS} days'
    WHERE expires_at IS NULL;
  `);
  await pool.query(`
    ALTER TABLE offers ADD COLUMN IF NOT EXISTS available_at TIMESTAMP;
  `);
  await pool.query(`
    ALTER TABLE offers ADD COLUMN IF NOT EXISTS city VARCHAR(120);
  `);
  await pool.query(`
    ALTER TABLE offers ADD COLUMN IF NOT EXISTS latitude NUMERIC(9, 6);
  `);
  await pool.query(`
    ALTER TABLE offers ADD COLUMN IF NOT EXISTS longitude NUMERIC(9, 6);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_offers_city ON offers(city);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_offers_available_at ON offers(available_at);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_offer_media_offer_id ON offer_media(offer_id, sort_order, id);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_provider_profiles_city ON provider_profiles(city);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_reviews_provider_user_id ON reviews(provider_user_id);
  `);
  await pool.query(`
    ALTER TABLE reviews
    ADD COLUMN IF NOT EXISTS booking_id INTEGER REFERENCES bookings(id) ON DELETE CASCADE;
  `);
  await pool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_reviews_booking ON reviews(booking_id);
  `);
  // Konverzace šly původně jen k rezervaci. Aby se dalo psát i k odpovědi na poptávku,
  // musí být booking_id volitelné a přibývá vazba na request_responses.
  await pool.query(`
    ALTER TABLE conversations
    ALTER COLUMN booking_id DROP NOT NULL;
  `);
  await pool.query(`
    ALTER TABLE conversations
    ADD COLUMN IF NOT EXISTS request_response_id INTEGER REFERENCES request_responses(id) ON DELETE CASCADE;
  `);
  await pool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_conversations_request_response
    ON conversations(request_response_id);
  `);
  await pool.query(`
    ALTER TABLE bookings
    ADD COLUMN IF NOT EXISTS tip_amount_cents INTEGER NOT NULL DEFAULT 0;
  `);
  await migrateTimestampsToTimestamptz();
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_bookings_provider_user_id ON bookings(provider_user_id);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_bookings_client_user_id ON bookings(client_user_id);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_conversations_provider_user_id ON conversations(provider_user_id);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_conversations_client_user_id ON conversations(client_user_id);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_conversation_messages_conversation_id
    ON conversation_messages(conversation_id, created_at DESC);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_popular_searches_rank ON popular_searches(search_count DESC, updated_at DESC);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_offer_views_offer_id ON offer_views(offer_id);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_requests_expires_at ON requests(expires_at);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_offer_views_viewed_at ON offer_views(viewed_at);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_request_views_request_id ON request_views(request_id);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_request_views_viewed_at ON request_views(viewed_at);
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS client_profiles (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      phone VARCHAR(40),
      profile_photo_url TEXT,
      bio TEXT,
      city VARCHAR(120),
      wallet_balance_cents INTEGER NOT NULL DEFAULT 0,
      wallet_total_refunded_cents INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS client_wallet_transactions (
      id SERIAL PRIMARY KEY,
      client_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      booking_id INTEGER REFERENCES bookings(id) ON DELETE SET NULL,
      direction VARCHAR(20) NOT NULL CHECK (direction IN ('credit', 'debit')),
      amount_cents INTEGER NOT NULL,
      reason VARCHAR(40) NOT NULL,
      note TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_offer_views_dedup ON offer_views(offer_id, session_id, viewed_at);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_offer_views_user_dedup ON offer_views(offer_id, viewer_user_id, viewed_at);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_request_views_dedup ON request_views(request_id, session_id, viewed_at);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_request_views_user_dedup ON request_views(request_id, viewer_user_id, viewed_at);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_request_responses_request_id ON request_responses(request_id);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_request_responses_provider_user_id ON request_responses(provider_user_id);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_favorite_providers_user_id ON favorite_providers(user_id, created_at DESC);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_saved_offers_user_id ON saved_offers(user_id, created_at DESC);
  `);
  await pool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_request_responses_unique_offer_per_request
    ON request_responses(request_id, offer_id);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_email_verification_codes_user_id
    ON email_verification_codes(user_id, created_at DESC);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_email_verification_codes_expires_at
    ON email_verification_codes(expires_at);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_id
    ON password_reset_tokens(user_id, created_at DESC);
  `);
  await pool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_password_reset_tokens_token_hash
    ON password_reset_tokens(token_hash);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_expires_at
    ON password_reset_tokens(expires_at);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_users_two_factor_enabled ON users(two_factor_enabled);
  `);
  await pool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub_unique
    ON users(google_sub)
    WHERE google_sub IS NOT NULL;
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_users_phone_verified_at ON users(phone_verified_at);
  `);

  await pool.query(`
    ALTER TABLE provider_profiles ADD COLUMN IF NOT EXISTS verification_status VARCHAR(20) NOT NULL DEFAULT 'not_requested';
  `);
  await pool.query(`
    ALTER TABLE provider_profiles ADD COLUMN IF NOT EXISTS credits_balance NUMERIC(10, 2) NOT NULL DEFAULT 0;
  `);
  await pool.query(`
    ALTER TABLE provider_profiles ADD COLUMN IF NOT EXISTS credits_total_earned NUMERIC(10, 2) NOT NULL DEFAULT 0;
  `);
  await pool.query(`
    ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS wallet_balance_cents INTEGER NOT NULL DEFAULT 0;
  `);
  await pool.query(`
    ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS wallet_total_refunded_cents INTEGER NOT NULL DEFAULT 0;
  `);
  await pool.query(`
    ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS phone_normalized VARCHAR(40);
  `);
  await pool.query(`
    ALTER TABLE provider_profiles ADD COLUMN IF NOT EXISTS verification_method VARCHAR(20);
  `);
  await pool.query(`
    ALTER TABLE provider_profiles ADD COLUMN IF NOT EXISTS company_id_number VARCHAR(16);
  `);
  await pool.query(`
    ALTER TABLE provider_profiles ADD COLUMN IF NOT EXISTS verification_document_url TEXT;
  `);
  await pool.query(`
    ALTER TABLE provider_profiles ADD COLUMN IF NOT EXISTS verification_intro_video_url TEXT;
  `);
  await pool.query(`
    ALTER TABLE provider_profiles ADD COLUMN IF NOT EXISTS verification_intro_video_mime_type VARCHAR(120);
  `);
  await pool.query(`
    ALTER TABLE provider_profiles ADD COLUMN IF NOT EXISTS verification_note TEXT;
  `);
  await pool.query(`
    ALTER TABLE provider_profiles ADD COLUMN IF NOT EXISTS verification_rejection_reason TEXT;
  `);
  await pool.query(`
    ALTER TABLE provider_profiles ADD COLUMN IF NOT EXISTS verification_requested_at TIMESTAMP;
  `);
  await pool.query(`
    ALTER TABLE provider_profiles ADD COLUMN IF NOT EXISTS verification_reviewed_at TIMESTAMP;
  `);
  await pool.query(`
    ALTER TABLE provider_profiles ADD COLUMN IF NOT EXISTS verification_reviewed_by_email VARCHAR(255);
  `);
  await pool.query(`
    ALTER TABLE provider_profiles ADD COLUMN IF NOT EXISTS cancellation_policy TEXT;
  `);
  await pool.query(`
    ALTER TABLE provider_profiles ADD COLUMN IF NOT EXISTS accepts_phone_contact BOOLEAN NOT NULL DEFAULT false;
  `);
  await pool.query(`
    ALTER TABLE provider_profiles ADD COLUMN IF NOT EXISTS accepts_email_contact BOOLEAN NOT NULL DEFAULT false;
  `);
  await pool.query(`
    ALTER TABLE provider_profiles ADD COLUMN IF NOT EXISTS slot_duration_minutes INTEGER NOT NULL DEFAULT 60;
  `);
  await pool.query(`
    ALTER TABLE provider_profiles ADD COLUMN IF NOT EXISTS buffer_minutes INTEGER NOT NULL DEFAULT 0;
  `);
  await pool.query(`
    ALTER TABLE provider_profiles ADD COLUMN IF NOT EXISTS minimum_notice_hours INTEGER NOT NULL DEFAULT 2;
  `);
  await pool.query(`
    ALTER TABLE provider_profiles ADD COLUMN IF NOT EXISTS phone_normalized VARCHAR(40);
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS phone_verification_codes (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      phone_normalized VARCHAR(40) NOT NULL,
      code_hash TEXT NOT NULL,
      expires_at TIMESTAMP NOT NULL,
      used_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_phone_verification_codes_user_id
    ON phone_verification_codes(user_id, created_at DESC);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_phone_verification_codes_phone_expires
    ON phone_verification_codes(phone_normalized, expires_at);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_provider_profiles_verification_status ON provider_profiles(verification_status);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_provider_availability_user_weekday ON provider_availability(user_id, weekday);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_provider_blocked_ranges_user_starts_at ON provider_blocked_ranges(user_id, starts_at);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_booking_issue_reports_booking_id ON booking_issue_reports(booking_id);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_at ON admin_audit_logs(created_at DESC);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_action_target ON admin_audit_logs(action_type, target_type, target_id);
  `);

  await backfillLegacyProviderProfiles();
  await seedDemoDataIfEmpty();

  console.log("Database initialized.");
  if (closePool) {
    await pool.end();
  }
}

if (require.main === module) {
  initDb().catch((error) => {
    console.error("Database initialization failed:", error);
    process.exit(1);
  });
}

module.exports = {
  initDb
};
