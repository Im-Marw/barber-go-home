const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");

process.env.NODE_ENV = "test";
process.env.SESSION_STORE = "memory";
process.env.MAIL_ENABLED = "false";
process.env.EMAIL_VERIFICATION_REQUIRED = "false";

const {
  OFFER_PRICE_LIMITS,
  SERVICE_DURATION_LIMITS,
  SLOT_DURATION_LIMITS,
  isValidDatabaseId
} = require("../src/utils/validation");
const { pool } = require("../src/db");
const { initDb } = require("../src/db/initDb");
const { startServer } = require("../src/server");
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

test("isValidDatabaseId rejects anything a Postgres INTEGER cannot hold", () => {
  assert.equal(isValidDatabaseId(12), true);
  assert.equal(isValidDatabaseId("2147483647"), true);
  ["0", "-1", "1.5", "abc", "1e20", "2147483648", "", null, undefined, NaN]
    .forEach((value) => assert.equal(isValidDatabaseId(value), false, `${value} má být odmítnuto`));
});

test("bad ids answer 404 instead of crashing the server", async () => {
  await initDb({ closePool: false });
  resetRateLimitBuckets();

  const server = startServer({ listenPort: 0, startReminderJobs: false });
  await once(server, "listening");
  const client = new SessionClient(`http://127.0.0.1:${server.address().port}`);

  try {
    for (const badId of ["abc", "1.5", "99999999999999999999", "-1", "0"]) {
      const detail = await client.raw(`/api/offers/${badId}`);
      assert.ok(detail.status < 500, `/api/offers/${badId} nesmí spadnout (bylo ${detail.status})`);
      assert.equal(detail.status, 404);

      const slots = await client.raw(`/api/offers/${badId}/slots`);
      assert.ok(slots.status < 500, `/api/offers/${badId}/slots nesmí spadnout`);

      const provider = await client.raw(`/api/provider-details/${badId}`);
      assert.ok(provider.status < 500, `/api/provider-details/${badId} nesmí spadnout`);
    }
  } finally {
    server.close();
    await once(server, "close");
  }
});

test("a malformed availableDate filter does not take down the listing", async () => {
  await initDb({ closePool: false });

  const server = startServer({ listenPort: 0, startReminderJobs: false });
  await once(server, "listening");
  const client = new SessionClient(`http://127.0.0.1:${server.address().port}`);

  try {
    for (const junk of ["not-a-date", "abc", "'", "--", "1e999", "[]", "null"]) {
      const result = await client.raw(`/api/public-market?availableDate=${encodeURIComponent(junk)}`);
      assert.equal(result.status, 200, `availableDate=${junk} shodilo výpis`);
      assert.ok(!result.data.degraded, `availableDate=${junk} vrátilo prázdný degradovaný výpis`);
    }

    // Platné datum se pořád musí uplatnit.
    const valid = await client.raw("/api/public-market?availableDate=2026-01-01");
    assert.equal(valid.status, 200);
    assert.ok(!valid.data.degraded);
  } finally {
    server.close();
    await once(server, "close");
  }
});

test("offer price, service duration and slot length are bounded", async () => {
  await initDb({ closePool: false });
  resetRateLimitBuckets();

  const server = startServer({ listenPort: 0, startReminderJobs: false });
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const providerEmail = `limits-p-${suffix}@example.com`;
  const clientEmail = `limits-c-${suffix}@example.com`;
  const password = "test1234";

  try {
    const provider = new SessionClient(baseUrl);
    const client = new SessionClient(baseUrl);

    await provider.request("/api/register", { method: "POST", body: JSON.stringify({
      name: "Limits", email: providerEmail, password, role: "nabizejici",
      phone: "+420777111222", city: "Praha", bio: "Barber.", travelKm: 10, serviceArea: "Praha" }) });
    await client.request("/api/register", { method: "POST", body: JSON.stringify({
      name: "Limits C", email: clientEmail, password, role: "poptavajici" }) });
    await pool.query(
      "UPDATE provider_profiles SET verification_status = 'approved' WHERE user_id = (SELECT id FROM users WHERE email = $1)",
      [providerEmail]
    );

    const offer = (extra) => provider.raw("/api/offers", { method: "POST", body: JSON.stringify({
      title: "Limit", description: "x", city: "Praha", price: "500", durationMinutes: 60, ...extra }) });

    // Cena
    assert.equal((await offer({ price: String(OFFER_PRICE_LIMITS.max + 1) })).status, 400, "cena nad stropem");
    assert.equal((await offer({ price: "-500" })).status, 400, "záporná cena");
    assert.equal((await offer({ price: "abc" })).status, 400, "cena není číslo");
    assert.equal((await offer({ price: String(OFFER_PRICE_LIMITS.max) })).status, 201, "cena na stropu projde");
    assert.equal((await offer({ price: "0" })).status, 201, "služba zdarma je povolená");

    // Délka služby
    assert.equal((await offer({ durationMinutes: SERVICE_DURATION_LIMITS.min - 1 })).status, 400);
    assert.equal((await offer({ durationMinutes: SERVICE_DURATION_LIMITS.max + 1 })).status, 400);
    assert.equal((await offer({ durationMinutes: 999999 })).status, 400);
    assert.equal((await offer({ durationMinutes: SERVICE_DURATION_LIMITS.max })).status, 201);

    // Rozpočet poptávky — bez horního stropu, ale musí to být číslo
    const request = (budget) => client.raw("/api/requests", { method: "POST", body: JSON.stringify({
      title: "Poptávka", description: "x", budget }) });
    assert.equal((await request("-500")).status, 400);
    assert.equal((await request("abc")).status, 400);
    assert.equal((await request("50000")).status, 201, "vysoký rozpočet projít má");
    assert.equal((await request("")).status, 201, "rozpočet je nepovinný");

    // Délka slotu v profilu barbera
    const profile = (slotDurationMinutes) => provider.raw("/api/profile", { method: "PUT", body: JSON.stringify({
      phone: "+420777111222", profilePhotoUrl: "", city: "Praha", bio: "x", serviceArea: "Praha",
      travelKm: "10", cancellationPolicy: "x", slotDurationMinutes, bufferMinutes: "0",
      minimumNoticeHours: "0", acceptsPhoneContact: true, acceptsEmailContact: true,
      weeklyAvailability: [], blockedRanges: [] }) });
    assert.equal((await profile(-5)).status, 400);
    assert.equal((await profile(100000)).status, 400);
    assert.equal((await profile(SLOT_DURATION_LIMITS.max)).status, 200);
  } finally {
    await pool.query("DELETE FROM users WHERE email LIKE $1", [`limits-%${suffix}@example.com`]);
    server.close();
    await once(server, "close");
  }
});

test("a price is never silently rewritten", async () => {
  await initDb({ closePool: false });
  resetRateLimitBuckets();

  const server = startServer({ listenPort: 0, startReminderJobs: false });
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const providerEmail = `price-${suffix}@example.com`;

  try {
    const provider = new SessionClient(baseUrl);
    await provider.request("/api/register", { method: "POST", body: JSON.stringify({
      name: "Price", email: providerEmail, password: "test1234", role: "nabizejici",
      phone: "+420777111222", city: "Praha", bio: "Barber.", travelKm: 10, serviceArea: "Praha" }) });
    await pool.query(
      "UPDATE provider_profiles SET verification_status = 'approved' WHERE user_id = (SELECT id FROM users WHERE email = $1)",
      [providerEmail]
    );

    // "-500" se dřív uložilo jako 500 a "1e5" jako 15 — tiché přepsání ceny.
    for (const junk of ["-500", "1e5", "5 0 0 abc"]) {
      const result = await provider.raw("/api/offers", { method: "POST", body: JSON.stringify({
        title: "Cena", description: "x", city: "Praha", price: junk, durationMinutes: 60 }) });
      assert.equal(result.status, 400, `cena ${junk} se má odmítnout, ne přepsat`);
    }

    const ok = await provider.request("/api/offers", { method: "POST", body: JSON.stringify({
      title: "Cena", description: "x", city: "Praha", price: "1 200 Kč", durationMinutes: 60 }) });
    assert.equal(Number(ok.item.numeric_price), 1200, "běžný český zápis ceny musí projít");
  } finally {
    await pool.query("DELETE FROM users WHERE email LIKE $1", [`price-%${suffix}@example.com`]);
    server.close();
    await once(server, "close");
  }
});
