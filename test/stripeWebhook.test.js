const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");

// Fake Stripe SDK musí být v require cache dřív, než ho utils/stripe načte.
const calls = { refunds: [] };
const stripePath = require.resolve("stripe");

class FakeStripe {
  get checkout() {
    return {
      sessions: {
        create: async () => ({ id: "cs_unused", payment_intent: "pi_unused", url: "https://stripe.test/x" })
      }
    };
  }

  get refunds() {
    return {
      create: async (params, options) => {
        calls.refunds.push({ params, options });
        return { id: "re_test", status: "succeeded" };
      }
    };
  }

  // Ověření podpisu nahrazujeme, zbytek webhooku běží doopravdy.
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

const { pool } = require("../src/db");
const { initDb } = require("../src/db/initDb");
const { startServer } = require("../src/server");
const { handleStripeWebhook } = require("../src/routes/stripe");
const { createBookingCheckoutSession } = require("../src/utils/stripe");

function fakeResponse() {
  return {
    statusCode: 200,
    payload: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.payload = body; return this; },
    send(body) { this.payload = body; return this; }
  };
}

async function deliverWebhook(type, session) {
  const res = fakeResponse();
  const body = Buffer.from(JSON.stringify({ type, data: { object: session } }));

  await handleStripeWebhook({ headers: { "stripe-signature": "t=1,v1=x" }, body }, res);
  return res;
}

async function createFixture({ paymentStatus, status = "confirmed", walletAppliedCents = 10000 }) {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const sessionId = `cs_test_${suffix}`;

  const provider = (await pool.query(
    "INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, 'x', 'nabizejici') RETURNING *",
    ["Webhook Provider", `webhook-provider-${suffix}@example.com`]
  )).rows[0];
  const client = (await pool.query(
    "INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, 'x', 'poptavajici') RETURNING *",
    ["Webhook Client", `webhook-client-${suffix}@example.com`]
  )).rows[0];
  const offer = (await pool.query(
    `INSERT INTO offers (user_id, title, description, price, numeric_price, city, duration_minutes)
     VALUES ($1, 'Webhook test', 'popis', '300', 300, 'Praha', 60) RETURNING *`,
    [provider.id]
  )).rows[0];
  const booking = (await pool.query(
    `INSERT INTO bookings (offer_id, provider_user_id, client_user_id, requested_at, status,
       payment_status, deposit_amount_cents, wallet_applied_cents, stripe_checkout_session_id)
     VALUES ($1, $2, $3, CURRENT_TIMESTAMP + interval '3 days', $4, $5, 30000, $6, $7) RETURNING *`,
    [offer.id, provider.id, client.id, status, paymentStatus, walletAppliedCents, sessionId]
  )).rows[0];

  return { booking, offer, provider, client, sessionId, suffix };
}

function checkoutSession(sessionId, amountTotal) {
  return {
    id: sessionId,
    mode: "payment",
    amount_total: amountTotal,
    payment_intent: `pi_${sessionId}`,
    metadata: { paymentKind: "booking_total_payment" }
  };
}

test("checkout session carries an expiry inside Stripe's allowed window", async () => {
  const before = Math.floor(Date.now() / 1000);
  const captured = [];

  const originalCheckout = Object.getOwnPropertyDescriptor(FakeStripe.prototype, "checkout");
  Object.defineProperty(FakeStripe.prototype, "checkout", {
    configurable: true,
    get() {
      return {
        sessions: {
          create: async (params) => {
            captured.push(params);
            return { id: "cs_expiry", payment_intent: "pi_expiry", url: "https://stripe.test/x" };
          }
        }
      };
    }
  });

  try {
    await createBookingCheckoutSession({
      booking: { id: 1, requested_at: "2026-10-01T10:00", wallet_applied_cents: 0 },
      offer: { id: 1, user_id: 2, title: "Střih" },
      amountCents: 20000,
      customerEmail: "klient@example.com"
    });

    const expiresAt = captured[0].expires_at;
    assert.ok(expiresAt >= before + 30 * 60, "Stripe vyžaduje expiraci nejdřív za 30 minut");
    assert.ok(expiresAt <= before + 24 * 60 * 60, "a nejpozději za 24 hodin");
  } finally {
    Object.defineProperty(FakeStripe.prototype, "checkout", originalCheckout);
  }
});

test("late payment on an expired booking is refunded instead of silently lost", async () => {
  await initDb({ closePool: false });
  const server = startServer({ listenPort: 0, startReminderJobs: false });
  await once(server, "listening");

  // Rezervace, kterou už expirační job zrušil.
  const fixture = await createFixture({ paymentStatus: "failed", status: "cancelled" });
  calls.refunds.length = 0;

  try {
    const res = await deliverWebhook("checkout.session.completed", checkoutSession(fixture.sessionId, 20000));

    assert.equal(res.statusCode, 200);
    assert.equal(calls.refunds.length, 1, "pozdní platba se musí vrátit");
    assert.equal(calls.refunds[0].params.amount, 20000);
    assert.ok(calls.refunds[0].options.idempotencyKey);

    const after = (await pool.query("SELECT * FROM bookings WHERE id = $1", [fixture.booking.id])).rows[0];
    assert.equal(after.payment_status, "failed", "zrušená rezervace se nesmí vzkřísit");
    assert.equal(after.paid_at, null);
  } finally {
    await pool.query("DELETE FROM users WHERE email LIKE $1", [`webhook-%${fixture.suffix}@example.com`]);
    server.close();
    await once(server, "close");
  }
});

test("a payment for the wrong amount is refunded and never marked paid", async () => {
  await initDb({ closePool: false });
  const server = startServer({ listenPort: 0, startReminderJobs: false });
  await once(server, "listening");

  const fixture = await createFixture({ paymentStatus: "requires_payment" });
  calls.refunds.length = 0;

  try {
    // Očekáváme 30000 − 10000 = 20000, přijde ale 5000.
    await deliverWebhook("checkout.session.completed", checkoutSession(fixture.sessionId, 5000));

    assert.equal(calls.refunds.length, 1);
    assert.equal(calls.refunds[0].params.amount, 5000);

    const after = (await pool.query("SELECT * FROM bookings WHERE id = $1", [fixture.booking.id])).rows[0];
    assert.equal(after.payment_status, "requires_payment");
  } finally {
    await pool.query("DELETE FROM users WHERE email LIKE $1", [`webhook-%${fixture.suffix}@example.com`]);
    server.close();
    await once(server, "close");
  }
});

test("a correct payment marks the booking paid without refunding", async () => {
  await initDb({ closePool: false });
  const server = startServer({ listenPort: 0, startReminderJobs: false });
  await once(server, "listening");

  const fixture = await createFixture({ paymentStatus: "requires_payment" });
  calls.refunds.length = 0;

  try {
    await deliverWebhook("checkout.session.completed", checkoutSession(fixture.sessionId, 20000));

    assert.equal(calls.refunds.length, 0);

    const after = (await pool.query("SELECT * FROM bookings WHERE id = $1", [fixture.booking.id])).rows[0];
    assert.equal(after.payment_status, "paid");
    assert.ok(after.paid_at);
    assert.equal(after.payment_expires_at, null);
  } finally {
    await pool.query("DELETE FROM users WHERE email LIKE $1", [`webhook-%${fixture.suffix}@example.com`]);
    server.close();
    await once(server, "close");
  }
});

test("checkout.session.expired clears the stale session reference", async () => {
  await initDb({ closePool: false });
  const server = startServer({ listenPort: 0, startReminderJobs: false });
  await once(server, "listening");

  const fixture = await createFixture({ paymentStatus: "requires_payment" });

  try {
    await deliverWebhook("checkout.session.expired", checkoutSession(fixture.sessionId, 20000));

    const after = (await pool.query("SELECT * FROM bookings WHERE id = $1", [fixture.booking.id])).rows[0];
    assert.equal(after.stripe_checkout_session_id, null);
  } finally {
    await pool.query("DELETE FROM users WHERE email LIKE $1", [`webhook-%${fixture.suffix}@example.com`]);
    server.close();
    await once(server, "close");
  }
});

test("expiring a booking keeps the checkout session id so a late payment can be traced", async () => {
  await initDb({ closePool: false });
  const { expireBookingPayment } = require("../src/models/marketModel");

  const fixture = await createFixture({ paymentStatus: "requires_payment" });

  try {
    const expired = await expireBookingPayment({ bookingId: fixture.booking.id });

    assert.equal(expired.payment_status, "failed");
    assert.equal(expired.status, "cancelled");
    assert.equal(
      expired.stripe_checkout_session_id,
      fixture.sessionId,
      "bez session id se pozdní platba nedá spárovat ani vrátit"
    );
  } finally {
    await pool.query("DELETE FROM users WHERE email LIKE $1", [`webhook-%${fixture.suffix}@example.com`]);
  }
});
