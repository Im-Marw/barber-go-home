const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { getNextWeekdayWindow } = require("./helpers/dateFixtures");

process.env.NODE_ENV = "test";
process.env.SESSION_STORE = "memory";
process.env.MAIL_ENABLED = "false";
process.env.EMAIL_VERIFICATION_REQUIRED = "false";
process.env.STRIPE_SECRET_KEY = "";
process.env.STRIPE_PUBLISHABLE_KEY = "";
process.env.STRIPE_WEBHOOK_SECRET = "";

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

test("marketplace main flow supports registration, offer, search, booking, chat and review", async (t) => {
  await initDb({ closePool: false });

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const providerEmail = `provider-${suffix}@example.com`;
  const clientEmail = `client-${suffix}@example.com`;
  const password = "test1234";

  const server = startServer({ listenPort: 0, startReminderJobs: false });
  await once(server, "listening");
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  const provider = new SessionClient(baseUrl);
  const client = new SessionClient(baseUrl);

  async function cleanup() {
    await pool.query("DELETE FROM users WHERE email = ANY($1::text[])", [[providerEmail, clientEmail]]);
    if (server._bookingReminderTimer) {
      clearInterval(server._bookingReminderTimer);
    }
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }

  t.after(cleanup);

  await provider.request("/api/register", {
    method: "POST",
    body: JSON.stringify({
      name: "Flow Provider",
      email: providerEmail,
      password,
      role: "nabizejici",
      phone: "+420777888999",
      city: "Praha",
      bio: "Barber pro integrační flow.",
      travelKm: 15,
      serviceArea: "Praha a okolí"
    })
  });

  await client.request("/api/register", {
    method: "POST",
    body: JSON.stringify({
      name: "Flow Client",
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
  const bookingWindow = getNextWeekdayWindow({ weekday: 1, startHour: 9, secondaryHour: 11 });

  await provider.request("/api/profile", {
    method: "PUT",
    body: JSON.stringify({
      phone: "+420777888999",
      profilePhotoUrl: "",
      city: "Praha",
      bio: "Barber pro integrační flow.",
      serviceArea: "Praha a okolí",
      travelKm: "15",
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
      title: `Flow offer ${suffix}`,
      description: "Kompletní integrační nabídka.",
      price: "700",
      clientType: "both",
      city: "Praha",
      availableAt: bookingWindow.availableAt,
      media: []
    })
  });

  await provider.request("/api/offers", {
    method: "POST",
    body: JSON.stringify({
      title: `Flow portfolio ${suffix}`,
      description: "Další služba pro portfolio detail.",
      price: "950",
      serviceCategory: "combo",
      durationMinutes: "75",
      priceDetails: "Střih + vousy + styling",
      clientType: "both",
      city: "Praha",
      availableAt: bookingWindow.secondaryAvailableAt,
      media: []
    })
  });

  const offerId = createdOffer.item.id;
  const publicMarket = await fetch(`${baseUrl}/api/public-market`);
  const marketData = await publicMarket.json();
  assert.equal(marketData.offers.some((item) => item.id === offerId), true);

  const detailPayload = await client.request(`/api/offers/${offerId}`);
  assert.equal(Array.isArray(detailPayload.providerOffers), true);
  assert.equal(detailPayload.providerOffers.length > 0, true);

  const slotsPayload = await client.request(`/api/offers/${offerId}/slots?fromDate=${bookingWindow.fromDate}&days=2`);
  assert.equal(Array.isArray(slotsPayload.slots), true);
  assert.equal(slotsPayload.slots.length > 0, true);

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
  assert.equal(bookingResponse.booking.provider_user_id, meProvider.user.id);

  const conversationPrepared = await provider.request("/api/conversations", {
    method: "POST",
    body: JSON.stringify({ bookingId })
  });
  assert.equal(conversationPrepared.conversation.booking_id, bookingId);

  const conversationId = conversationPrepared.conversation.id;
  await provider.request(`/api/conversations/${conversationId}/messages`, {
    method: "POST",
    body: JSON.stringify({ body: "Termín potvrzuji." })
  });

  const providerConversations = await provider.request("/api/conversations");
  assert.equal(providerConversations.conversations.some((item) => item.id === conversationId), true);

  await provider.request(`/api/bookings/${bookingId}`, {
    method: "PATCH",
    body: JSON.stringify({ status: "confirmed" })
  });

  await pool.query(
    `
      INSERT INTO client_profiles (user_id, wallet_balance_cents)
      VALUES ($1, 70000)
      ON CONFLICT (user_id)
      DO UPDATE SET wallet_balance_cents = EXCLUDED.wallet_balance_cents
    `,
    [meClient.user.id]
  );

  const paymentResponse = await client.request(`/api/bookings/${bookingId}/checkout-session`, {
    method: "POST"
  });
  assert.equal(paymentResponse.paymentRequired, false);
  assert.equal(paymentResponse.booking.payment_status, "paid");

  await provider.request(`/api/bookings/${bookingId}`, {
    method: "PATCH",
    body: JSON.stringify({ action: "provider_completed" })
  });

  await client.request(`/api/bookings/${bookingId}`, {
    method: "PATCH",
    body: JSON.stringify({ action: "client_completed" })
  });

  const repeatContext = await client.request(`/api/bookings/${bookingId}/repeat-context`);
  assert.equal(repeatContext.booking.id, bookingId);
  assert.equal(repeatContext.booking.offer_id, offerId);
  assert.equal(repeatContext.booking.provider_user_id, meProvider.user.id);
  assert.equal(repeatContext.booking.note, "Prosím potvrdit.");

  const reviewResponse = await client.request("/api/reviews", {
    method: "POST",
    body: JSON.stringify({
      providerUserId: meProvider.user.id,
      bookingId,
      rating: 5,
      comment: "Skvělá služba."
    })
  });

  assert.equal(reviewResponse.review.rating, 5);
  assert.equal(reviewResponse.review.booking_id, bookingId);
  assert.equal(reviewResponse.review.offer_id, offerId);

  // Druhá recenze na tu samou rezervaci musí skončit na unique indexu.
  await assert.rejects(
    client.request("/api/reviews", {
      method: "POST",
      body: JSON.stringify({
        providerUserId: meProvider.user.id,
        bookingId,
        rating: 1,
        comment: "Pokus o druhé hodnocení."
      })
    }),
    /Tuhle rezervaci jsi už hodnotil\./
  );

  const reportResponse = await client.request(`/api/bookings/${bookingId}/report-issue`, {
    method: "POST",
    body: JSON.stringify({ details: "Testovací report po dokončení." })
  });

  assert.equal(reportResponse.report.booking_id, bookingId);
});
