const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { getFutureLocalDateTime } = require("./helpers/dateFixtures");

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

test("client can save offers and favorite providers", async (t) => {
  await initDb({ closePool: false });

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const providerEmail = `favorites-provider-${suffix}@example.com`;
  const clientEmail = `favorites-client-${suffix}@example.com`;
  const password = "test1234";

  const server = startServer({ listenPort: 0, startReminderJobs: false });
  await once(server, "listening");
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  const provider = new SessionClient(baseUrl);
  const client = new SessionClient(baseUrl);

  async function cleanup() {
    await pool.query("DELETE FROM users WHERE email = ANY($1::text[])", [[providerEmail, clientEmail]]);
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }

  t.after(cleanup);

  await provider.request("/api/register", {
    method: "POST",
    body: JSON.stringify({
      name: "Favorites Provider",
      email: providerEmail,
      password,
      role: "nabizejici",
      phone: "+420777123123",
      city: "Praha",
      bio: "Barber pro oblíbené flow."
    })
  });

  await client.request("/api/register", {
    method: "POST",
    body: JSON.stringify({
      name: "Favorites Client",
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

  const providerMe = await provider.request("/api/me");
  const availableAt = getFutureLocalDateTime({ daysAhead: 7, hour: 9 });

  const createdOffer = await provider.request("/api/offers", {
    method: "POST",
    body: JSON.stringify({
      title: `Saved offer ${suffix}`,
      description: "Nabídka pro ukládání a oblíbené.",
      price: "650",
      serviceCategory: "haircut",
      durationMinutes: "60",
      clientType: "both",
      city: "Praha",
      availableAt,
      media: []
    })
  });

  const offerId = createdOffer.item.id;
  const providerUserId = providerMe.user.id;

  const beforeDetail = await client.request(`/api/offers/${offerId}`);
  assert.equal(beforeDetail.savedByCurrentUser, false);

  const beforeProvider = await client.request(`/api/provider-details/${providerUserId}`);
  assert.equal(beforeProvider.favoritedByCurrentUser, false);

  await client.request(`/api/offers/${offerId}/save`, {
    method: "POST"
  });

  await client.request(`/api/providers/${providerUserId}/favorite`, {
    method: "POST"
  });

  const afterDetail = await client.request(`/api/offers/${offerId}`);
  assert.equal(afterDetail.savedByCurrentUser, true);

  const afterProvider = await client.request(`/api/provider-details/${providerUserId}`);
  assert.equal(afterProvider.favoritedByCurrentUser, true);

  const market = await client.request("/api/market");
  assert.equal(Array.isArray(market.savedOffers), true);
  assert.equal(Array.isArray(market.favoriteProviders), true);
  assert.equal(market.savedOffers.some((item) => item.id === offerId), true);
  assert.equal(market.favoriteProviders.some((item) => item.user_id === providerUserId), true);

  await client.request(`/api/offers/${offerId}/save`, {
    method: "DELETE"
  });

  await client.request(`/api/providers/${providerUserId}/favorite`, {
    method: "DELETE"
  });

  const marketAfterRemoval = await client.request("/api/market");
  assert.equal(marketAfterRemoval.savedOffers.some((item) => item.id === offerId), false);
  assert.equal(marketAfterRemoval.favoriteProviders.some((item) => item.user_id === providerUserId), false);
});
