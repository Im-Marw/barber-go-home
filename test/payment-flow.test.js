const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { getNextWeekdayWindow } = require("./helpers/dateFixtures");

process.env.NODE_ENV = "test";
process.env.SESSION_STORE = "memory";
process.env.MAIL_ENABLED = "false";
process.env.EMAIL_VERIFICATION_REQUIRED = "false";

const { pool } = require("../src/db");
const { initDb } = require("../src/db/initDb");
const { startServer } = require("../src/server");

class SessionClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.cookies = new Map();
  }

  get cookieHeader() {
    return [...this.cookies.entries()].map(([key, value]) => `${key}=${value}`).join("; ");
  }

  updateCookies(response) {
    const setCookie = response.headers.getSetCookie ? response.headers.getSetCookie() : [];
    setCookie.forEach((item) => {
      const [pair] = String(item).split(";");
      const [name, value] = pair.split("=");
      if (name && value) {
        this.cookies.set(name.trim(), value.trim());
      }
    });
  }

  async request(path, options = {}) {
    const headers = {
      "content-type": "application/json",
      ...(options.headers || {})
    };

    if (this.cookies.size) {
      headers.cookie = this.cookieHeader;
    }

    const response = await fetch(`${this.baseUrl}${path}`, {
      ...options,
      headers
    });

    this.updateCookies(response);
    const text = await response.text();
    const data = text ? JSON.parse(text) : null;

    if (!response.ok) {
      throw new Error(data?.message || `Request failed with ${response.status}`);
    }

    return data;
  }
}

async function setupBookingFlowFixture({ price = "499", walletBalanceCents = 0 } = {}) {
  await initDb({ closePool: false });
  const bookingWindow = getNextWeekdayWindow({ weekday: 1, startHour: 9, secondaryHour: 11 });

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const providerEmail = `payment-provider-${suffix}@example.com`;
  const clientEmail = `payment-client-${suffix}@example.com`;
  const password = "test1234";

  const server = startServer({ listenPort: 0, startReminderJobs: false });
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const provider = new SessionClient(baseUrl);
  const client = new SessionClient(baseUrl);

  await provider.request("/api/register", {
    method: "POST",
    body: JSON.stringify({
      name: "Payment Provider",
      email: providerEmail,
      password,
      role: "nabizejici",
      phone: "+420777888999",
      city: "Praha",
      bio: "Barber pro payment flow test.",
      travelKm: 10,
      serviceArea: "Praha"
    })
  });

  await client.request("/api/register", {
    method: "POST",
    body: JSON.stringify({
      name: "Payment Client",
      email: clientEmail,
      password,
      role: "poptavajici"
    })
  });

  await pool.query(
    "UPDATE provider_profiles SET verification_status = 'approved' WHERE user_id = (SELECT id FROM users WHERE email = $1)",
    [providerEmail]
  );

  await provider.request("/api/login", {
    method: "POST",
    body: JSON.stringify({ email: providerEmail, password })
  });

  await client.request("/api/login", {
    method: "POST",
    body: JSON.stringify({ email: clientEmail, password })
  });

  const meProvider = await provider.request("/api/me");
  const meClient = await client.request("/api/me");

  await provider.request("/api/profile", {
    method: "PUT",
    body: JSON.stringify({
      phone: "+420777888999",
      profilePhotoUrl: "",
      city: "Praha",
      bio: "Barber pro payment flow test.",
      serviceArea: "Praha",
      travelKm: "10",
      cancellationPolicy: "Zrušení zdarma 24 hodin předem.",
      slotDurationMinutes: "60",
      bufferMinutes: "0",
      minimumNoticeHours: "0",
      acceptsPhoneContact: true,
      acceptsEmailContact: true,
      weeklyAvailability: [
        { weekday: 1, start_time: "09:00", end_time: "12:00" }
      ],
      blockedRanges: []
    })
  });

  const createdOffer = await provider.request("/api/offers", {
    method: "POST",
    body: JSON.stringify({
      title: `Payment offer ${suffix}`,
      description: "Kompletní platební nabídka.",
      price,
      clientType: "both",
      city: "Praha",
      availableAt: bookingWindow.availableAt,
      media: []
    })
  });

  const offerId = createdOffer.item.id;
  const slotsPayload = await client.request(`/api/offers/${offerId}/slots?fromDate=${bookingWindow.fromDate}&days=2`);
  const bookingAt = slotsPayload.slots[0].starts_at;

  const bookingResponse = await client.request("/api/bookings", {
    method: "POST",
    body: JSON.stringify({
      offerId,
      providerUserId: meProvider.user.id,
      requestedAt: bookingAt,
      note: "Prosím potvrdit."
    })
  });

  const bookingId = bookingResponse.booking.id;

  if (walletBalanceCents > 0) {
    await pool.query(
      `
        INSERT INTO client_profiles (user_id, wallet_balance_cents)
        VALUES ($1, $2)
        ON CONFLICT (user_id)
        DO UPDATE SET wallet_balance_cents = EXCLUDED.wallet_balance_cents
      `,
      [meClient.user.id, walletBalanceCents]
    );
  }

  await provider.request(`/api/bookings/${bookingId}`, {
    method: "PATCH",
    body: JSON.stringify({ status: "confirmed" })
  });

  return {
    server,
    providerEmail,
    clientEmail,
    provider,
    client,
    bookingId,
    clientUserId: meClient.user.id,
    cleanup: async () => {
      if (server._bookingReminderTimer) {
        clearInterval(server._bookingReminderTimer);
      }

      await pool.query("DELETE FROM users WHERE email = ANY($1::text[])", [[providerEmail, clientEmail]]);
      await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    }
  };
}

test("confirmed booking can be fully paid from wallet even when Stripe is disabled", async (t) => {
  process.env.STRIPE_SECRET_KEY = "";
  process.env.STRIPE_PUBLISHABLE_KEY = "";

  const fixture = await setupBookingFlowFixture({ price: "499", walletBalanceCents: 49900 });
  t.after(fixture.cleanup);

  const summary = await fixture.client.request(`/api/bookings/${fixture.bookingId}/payment-summary`);
  assert.equal(summary.paymentRequired, false);
  assert.equal(summary.summary.totalAmountCents, 49900);
  assert.equal(summary.summary.walletAppliedCents, 49900);
  assert.equal(summary.summary.remainingAmountCents, 0);
  assert.equal(summary.summary.isFullyCoveredByWallet, true);

  const payment = await fixture.client.request(`/api/bookings/${fixture.bookingId}/checkout-session`, {
    method: "POST"
  });

  assert.equal(payment.paymentRequired, false);
  assert.equal(payment.booking.payment_status, "paid");
  assert.equal(payment.booking.wallet_applied_cents, 49900);
  assert.equal(payment.walletBalanceCents, 0);

  const walletTx = await pool.query(
    `
      SELECT direction, amount_cents, reason
      FROM client_wallet_transactions
      WHERE booking_id = $1
      ORDER BY id ASC
    `,
    [fixture.bookingId]
  );

  assert.deepEqual(
    walletTx.rows.map((row) => [row.direction, Number(row.amount_cents), row.reason]),
    [["debit", 49900, "booking_payment"]]
  );

  const clientMarket = await fixture.client.request("/api/market");
  assert.equal(clientMarket.clientBookings.some((item) => item.id === fixture.bookingId && item.payment_status === "paid"), true);
  assert.equal(clientMarket.clientWalletTransactions.some((item) => item.booking_id === fixture.bookingId && item.offer_id), true);

  const providerMarket = await fixture.provider.request("/api/market");
  assert.equal(providerMarket.providerBookings.some((item) => item.id === fixture.bookingId && item.payment_status === "paid"), true);
});

test("payment summary shows partial wallet coverage and Stripe remainder", async (t) => {
  process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
  process.env.STRIPE_PUBLISHABLE_KEY = "pk_test_dummy";

  const fixture = await setupBookingFlowFixture({ price: "499", walletBalanceCents: 20000 });
  t.after(async () => {
    process.env.STRIPE_SECRET_KEY = "";
    process.env.STRIPE_PUBLISHABLE_KEY = "";
    await fixture.cleanup();
  });

  const summary = await fixture.client.request(`/api/bookings/${fixture.bookingId}/payment-summary`);

  assert.equal(summary.paymentRequired, true);
  assert.equal(summary.stripeEnabled, true);
  assert.equal(summary.summary.totalAmountCents, 49900);
  assert.equal(summary.summary.walletAppliedCents, 20000);
  assert.equal(summary.summary.remainingAmountCents, 29900);
  assert.equal(summary.summary.isFullyCoveredByWallet, false);
  assert.equal(summary.summary.hasReservedWalletAmount, false);
});
