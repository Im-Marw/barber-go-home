const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");

// Fake Stripe SDK musí být v cache dřív, než ho utils/stripe načte.
const calls = { sessions: [], refunds: [] };
const stripePath = require.resolve("stripe");

class FakeStripe {
  get checkout() {
    return {
      sessions: {
        create: async (params) => {
          calls.sessions.push(params);
          return {
            id: `cs_tip_${calls.sessions.length}`,
            payment_intent: `pi_tip_${calls.sessions.length}`,
            url: "https://stripe.test/checkout"
          };
        },
        retrieve: async () => ({ status: "complete" }),
        expire: async () => ({ status: "expired" })
      }
    };
  }

  get refunds() {
    return {
      create: async (params, options) => {
        calls.refunds.push({ params, options });
        return { id: "re_tip", status: "succeeded" };
      }
    };
  }

  get webhooks() {
    return { constructEvent: (payload) => JSON.parse(payload.toString()) };
  }
}

require.cache[stripePath] = { id: stripePath, filename: stripePath, loaded: true, exports: FakeStripe };

process.env.NODE_ENV = "test";
process.env.SESSION_STORE = "memory";
process.env.MAIL_ENABLED = "false";
process.env.EMAIL_VERIFICATION_REQUIRED = "false";
process.env.STRIPE_SECRET_KEY = "sk_test_fake";
process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_fake";

const { buildBookingPaymentBreakdown, isValidTipAmount, MAX_TIP_CENTS } = require("../src/utils/walletPayments");
const { pool } = require("../src/db");
const { initDb } = require("../src/db/initDb");
const { startServer } = require("../src/server");
const { handleStripeWebhook } = require("../src/routes/stripe");
const { resetRateLimitBuckets } = require("../src/middleware/rateLimit");

class SessionClient {
  constructor(baseUrl) { this.baseUrl = baseUrl; this.cookies = new Map(); }
  updateCookies(response) {
    (response.headers.getSetCookie ? response.headers.getSetCookie() : []).forEach((item) => {
      const [pair] = String(item).split(";");
      const separator = pair.indexOf("=");
      if (separator > 0) this.cookies.set(pair.slice(0, separator).trim(), pair.slice(separator + 1).trim());
    });
  }
  async raw(p, options = {}) {
    const headers = { "content-type": "application/json", ...(options.headers || {}) };
    if (this.cookies.size) headers.cookie = [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    const response = await fetch(`${this.baseUrl}${p}`, { ...options, headers });
    this.updateCookies(response);
    const text = await response.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (_) { data = null; }
    return { status: response.status, data };
  }
  async request(p, options = {}) {
    const result = await this.raw(p, options);
    if (result.status >= 400) throw new Error(result.data?.message || `Request failed with ${result.status}`);
    return result.data;
  }
}

// Rezervace připravená rovnou v DB — zkracuje to cestu k platbě.
async function createPaidReadyBooking({ walletAppliedCents = 0, walletBalanceCents = 0 } = {}) {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const provider = (await pool.query(
    "INSERT INTO users (name, email, password_hash, role, email_verified_at) VALUES ($1, $2, 'x', 'nabizejici', CURRENT_TIMESTAMP) RETURNING *",
    ["Tip Provider", `tip-provider-${suffix}@example.com`]
  )).rows[0];
  const client = (await pool.query(
    "INSERT INTO users (name, email, password_hash, role, email_verified_at) VALUES ($1, $2, 'x', 'poptavajici', CURRENT_TIMESTAMP) RETURNING *",
    ["Tip Client", `tip-client-${suffix}@example.com`]
  )).rows[0];
  const offer = (await pool.query(
    `INSERT INTO offers (user_id, title, description, price, numeric_price, city, duration_minutes)
     VALUES ($1, 'Tip test', 'popis', '300', 300, 'Praha', 60) RETURNING *`,
    [provider.id]
  )).rows[0];
  // Nabídka je veřejně viditelná jen u schváleného barbera.
  await pool.query(
    `INSERT INTO provider_profiles (user_id, phone, bio, city, verification_status)
     VALUES ($1, '+420777111222', 'Barber.', 'Praha', 'approved')
     ON CONFLICT (user_id) DO UPDATE SET verification_status = 'approved'`,
    [provider.id]
  );

  const booking = (await pool.query(
    `INSERT INTO bookings (offer_id, provider_user_id, client_user_id, requested_at, status,
       payment_status, deposit_amount_cents, wallet_applied_cents, payment_expires_at)
     VALUES ($1, $2, $3, CURRENT_TIMESTAMP + interval '3 days', 'confirmed', 'requires_payment',
       30000, $4, CURRENT_TIMESTAMP + interval '30 minutes') RETURNING *`,
    [offer.id, provider.id, client.id, walletAppliedCents]
  )).rows[0];

  await pool.query(
    `INSERT INTO client_profiles (user_id, wallet_balance_cents) VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE SET wallet_balance_cents = $2`,
    [client.id, walletBalanceCents]
  );

  return { suffix, provider, client, offer, booking };
}

test("the wallet covers the service but never the tip", () => {
  const breakdown = buildBookingPaymentBreakdown({
    bookingAmountCents: 30000,
    walletBalanceCents: 30000,
    tipAmountCents: 10000
  });

  assert.equal(breakdown.walletAppliedCents, 30000, "wallet pokryje celou službu");
  assert.equal(breakdown.serviceRemainderCents, 0);
  assert.equal(breakdown.remainingAmountCents, 10000, "kartou zbývá jen dýško");
  assert.equal(breakdown.grandTotalCents, 40000);
  assert.equal(breakdown.isFullyCoveredByWallet, false);
});

test("tip amounts outside the allowed range are rejected", () => {
  assert.equal(isValidTipAmount(0), true);
  assert.equal(isValidTipAmount(10000), true);
  assert.equal(isValidTipAmount(MAX_TIP_CENTS), true);
  [-1, MAX_TIP_CENTS + 1, 1.5, NaN, "abc", null].forEach((value) => {
    assert.equal(isValidTipAmount(value), false, `${value} má být odmítnuto`);
  });
});

test("checkout charges the tip on top and bills it as its own line", async () => {
  await initDb({ closePool: false });
  resetRateLimitBuckets();
  calls.sessions.length = 0;

  const server = startServer({ listenPort: 0, startReminderJobs: false });
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const fixture = await createPaidReadyBooking();

  try {
    await pool.query("UPDATE users SET password_hash = $1 WHERE id = $2",
      [require("bcryptjs").hashSync("test1234", 8), fixture.client.id]);

    const client = new SessionClient(baseUrl);
    await client.request("/api/login", { method: "POST", body: JSON.stringify({
      email: fixture.client.email, password: "test1234" }) });

    const result = await client.request(`/api/bookings/${fixture.booking.id}/checkout-session`, {
      method: "POST", body: JSON.stringify({ tipAmountCents: 10000 }) });

    assert.equal(result.remainingAmountCents, 40000, "300 Kč služba + 100 Kč dýško");
    assert.equal(result.tipAmountCents, 10000);

    const items = calls.sessions[0].line_items;
    assert.equal(items.length, 2, "služba a dýško jako dvě položky");
    assert.equal(items[0].price_data.unit_amount, 30000);
    assert.equal(items[1].price_data.unit_amount, 10000);
    assert.equal(items[1].price_data.product_data.name, "Spropitné");

    const stored = (await pool.query("SELECT tip_amount_cents FROM bookings WHERE id = $1", [fixture.booking.id])).rows[0];
    assert.equal(Number(stored.tip_amount_cents), 10000, "dýško se uloží na rezervaci");
  } finally {
    await pool.query("DELETE FROM users WHERE email LIKE $1", [`tip-%${fixture.suffix}@example.com`]);
    server.close();
    await once(server, "close");
  }
});

test("an invalid tip is refused before any money moves", async () => {
  await initDb({ closePool: false });
  resetRateLimitBuckets();
  calls.sessions.length = 0;

  const server = startServer({ listenPort: 0, startReminderJobs: false });
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const fixture = await createPaidReadyBooking();

  try {
    await pool.query("UPDATE users SET password_hash = $1 WHERE id = $2",
      [require("bcryptjs").hashSync("test1234", 8), fixture.client.id]);
    const client = new SessionClient(baseUrl);
    await client.request("/api/login", { method: "POST", body: JSON.stringify({
      email: fixture.client.email, password: "test1234" }) });

    for (const tip of [-100, 1.5, MAX_TIP_CENTS + 1, "abc"]) {
      const result = await client.raw(`/api/bookings/${fixture.booking.id}/checkout-session`, {
        method: "POST", body: JSON.stringify({ tipAmountCents: tip }) });
      assert.equal(result.status, 400, `dýško ${tip} se má odmítnout`);
    }

    assert.equal(calls.sessions.length, 0, "Stripe se nesmí vůbec zavolat");
  } finally {
    await pool.query("DELETE FROM users WHERE email LIKE $1", [`tip-%${fixture.suffix}@example.com`]);
    server.close();
    await once(server, "close");
  }
});

test("the webhook accepts a payment that includes the tip", async () => {
  await initDb({ closePool: false });
  calls.refunds.length = 0;
  const fixture = await createPaidReadyBooking();

  try {
    await pool.query(
      "UPDATE bookings SET tip_amount_cents = 10000, stripe_checkout_session_id = $1 WHERE id = $2",
      ["cs_tip_hook", fixture.booking.id]
    );

    const res = {
      statusCode: 200, payload: null,
      status(code) { this.statusCode = code; return this; },
      json(body) { this.payload = body; return this; },
      send(body) { this.payload = body; return this; }
    };
    const body = Buffer.from(JSON.stringify({
      type: "checkout.session.completed",
      data: { object: {
        id: "cs_tip_hook", mode: "payment", amount_total: 40000,
        payment_intent: "pi_tip_hook", metadata: { paymentKind: "booking_total_payment" }
      } }
    }));

    await handleStripeWebhook({ headers: { "stripe-signature": "x" }, body }, res);

    assert.equal(calls.refunds.length, 0, "správná částka se nesmí refundovat");
    const after = (await pool.query("SELECT payment_status FROM bookings WHERE id = $1", [fixture.booking.id])).rows[0];
    assert.equal(after.payment_status, "paid");
  } finally {
    await pool.query("DELETE FROM users WHERE email LIKE $1", [`tip-%${fixture.suffix}@example.com`]);
  }
});

test("an admin refund returns the service and the tip", async () => {
  await initDb({ closePool: false });
  resetRateLimitBuckets();
  calls.refunds.length = 0;

  const server = startServer({ listenPort: 0, startReminderJobs: false });
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const fixture = await createPaidReadyBooking({ walletAppliedCents: 10000 });
  const adminEmail = `tip-admin-${fixture.suffix}@example.com`;

  try {
    // 300 Kč služba: 100 Kč z walletu, 200 Kč kartou, plus 100 Kč dýško kartou.
    await pool.query(
      `UPDATE bookings SET payment_status = 'paid', tip_amount_cents = 10000,
       stripe_payment_intent_id = 'pi_tip_refund', paid_at = CURRENT_TIMESTAMP WHERE id = $1`,
      [fixture.booking.id]
    );
    await pool.query(
      "INSERT INTO users (name, email, password_hash, role, email_verified_at) VALUES ($1, $2, $3, 'poptavajici', CURRENT_TIMESTAMP)",
      ["Tip Admin", adminEmail, require("bcryptjs").hashSync("test1234", 8)]
    );
    process.env.ADMIN_EMAILS = adminEmail;

    const admin = new SessionClient(baseUrl);
    await admin.request("/api/login", { method: "POST", body: JSON.stringify({
      email: adminEmail, password: "test1234" }) });

    const result = await admin.request(`/api/admin/bookings/${fixture.booking.id}/refund`, {
      method: "POST", body: JSON.stringify({ mode: "card", refundReason: "Barber zrušil" }) });

    assert.ok(result.booking);
    assert.equal(calls.refunds.length, 1);
    assert.equal(calls.refunds[0].params.amount, 30000, "kartou se vrací 200 Kč služby + 100 Kč dýška");

    const wallet = (await pool.query("SELECT wallet_balance_cents FROM client_profiles WHERE user_id = $1",
      [fixture.client.id])).rows[0];
    assert.equal(Number(wallet.wallet_balance_cents), 10000, "walletová část jde zpátky do walletu");

    const after = (await pool.query("SELECT refund_amount_cents FROM bookings WHERE id = $1",
      [fixture.booking.id])).rows[0];
    assert.equal(Number(after.refund_amount_cents), 40000, "celkem se vrací služba i dýško");
  } finally {
    process.env.ADMIN_EMAILS = "";
    await pool.query("DELETE FROM users WHERE email LIKE $1", [`tip-%${fixture.suffix}@example.com`]);
    server.close();
    await once(server, "close");
  }
});
