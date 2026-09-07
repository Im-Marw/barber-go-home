const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

process.env.NODE_ENV = "test";
process.env.SESSION_STORE = "memory";
process.env.MAIL_ENABLED = "false";
process.env.EMAIL_VERIFICATION_REQUIRED = "false";

const { APP_TIME_ZONE } = require("../src/config/timezone");
const { pool } = require("../src/db");
const { initDb } = require("../src/db/initDb");
const { startServer } = require("../src/server");
const { resetRateLimitBuckets } = require("../src/middleware/rateLimit");

// Skutečná frontendová funkce, ne její napodobenina — právě ta zobrazovala špatný čas.
function loadFormatDateTime() {
  const noop = () => {};
  const el = { classList: { add: noop, remove: noop, toggle: noop, contains: () => false }, style: {}, dataset: {},
    setAttribute: noop, removeAttribute: noop, getAttribute: () => null, addEventListener: noop,
    removeEventListener: noop, appendChild: noop, remove: noop, closest: () => null,
    querySelector: () => null, querySelectorAll: () => [], focus: noop, innerHTML: "", textContent: "" };
  const doc = { documentElement: el, body: el, head: el, readyState: "complete",
    createElement: () => ({ ...el, style: {}, dataset: {} }), getElementById: () => null,
    querySelector: () => null, querySelectorAll: () => [], addEventListener: noop, removeEventListener: noop };
  const store = new Map();
  const win = { appShared: {}, document: doc,
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    location: { href: "http://localhost/", pathname: "/", search: "" },
    matchMedia: () => ({ matches: false, addEventListener: noop, addListener: noop }),
    addEventListener: noop, removeEventListener: noop, setTimeout: noop, clearTimeout: noop,
    scrollTo: noop, scrollY: 0, innerHeight: 800, fetch: async () => ({}) };
  const sandbox = { window: win, document: doc, navigator: { userAgent: "node" }, console,
    setTimeout, clearTimeout, setInterval, clearInterval, Headers, URL, URLSearchParams,
    fetch: win.fetch, localStorage: win.localStorage };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "public", "js", "shared.js"), "utf8"), sandbox, { filename: "shared.js" });
  return win.appShared.formatDateTime;
}

class SessionClient {
  constructor(baseUrl) { this.baseUrl = baseUrl; this.cookies = new Map(); }
  updateCookies(response) {
    (response.headers.getSetCookie ? response.headers.getSetCookie() : []).forEach((item) => {
      const [pair] = String(item).split(";");
      const separator = pair.indexOf("=");
      if (separator > 0) this.cookies.set(pair.slice(0, separator).trim(), pair.slice(separator + 1).trim());
    });
  }
  async request(p, options = {}) {
    const headers = { "content-type": "application/json", ...(options.headers || {}) };
    if (this.cookies.size) headers.cookie = [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    const response = await fetch(`${this.baseUrl}${p}`, { ...options, headers });
    this.updateCookies(response);
    const text = await response.text();
    const data = text ? JSON.parse(text) : null;
    if (response.status >= 400) throw new Error(data?.message || `Request failed with ${response.status}`);
    return data;
  }
}

const pad = (n) => String(n).padStart(2, "0");
const toLocalInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

test("the app pins its timezone to Europe/Prague", () => {
  assert.equal(APP_TIME_ZONE, "Europe/Prague");
  assert.equal(process.env.TZ, "Europe/Prague");
});

test("every timestamp column carries a timezone", async () => {
  await initDb({ closePool: false });

  const naive = await pool.query(`
    SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND data_type = 'timestamp without time zone'
      AND table_name <> 'user_sessions'
  `);

  assert.deepEqual(naive.rows, [], "TIMESTAMP bez zóny se čte posunutý — patří tam TIMESTAMPTZ");
});

test("database connections agree on the app timezone", async () => {
  const result = await pool.query("SHOW timezone");
  assert.equal(result.rows[0].TimeZone, APP_TIME_ZONE);
});

test("formatDateTime renders a stored instant in Prague time", () => {
  const formatDateTime = loadFormatDateTime();

  // 07:00 UTC v létě = 09:00 v Praze.
  assert.match(formatDateTime("2026-09-10T07:00:00.000Z"), /09:00/);
  // Údaj bez zóny je to, co uživatel právě napsal — bere se doslova.
  assert.match(formatDateTime("2026-09-10T09:00"), /09:00/);
  // Zimní čas je UTC+1.
  assert.match(formatDateTime("2026-01-10T08:00:00.000Z"), /09:00/);
});

test("a booking keeps the time the client picked", async () => {
  await initDb({ closePool: false });
  resetRateLimitBuckets();

  const formatDateTime = loadFormatDateTime();
  const server = startServer({ listenPort: 0, startReminderJobs: false });
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const password = "test1234";
  const providerEmail = `tz-provider-${suffix}@example.com`;
  const clientEmail = `tz-client-${suffix}@example.com`;

  try {
    const provider = new SessionClient(baseUrl);
    const client = new SessionClient(baseUrl);

    await provider.request("/api/register", { method: "POST", body: JSON.stringify({
      name: "TZ Provider", email: providerEmail, password, role: "nabizejici",
      phone: "+420777111222", city: "Praha", bio: "Barber.", travelKm: 10, serviceArea: "Praha" }) });
    await client.request("/api/register", { method: "POST", body: JSON.stringify({
      name: "TZ Client", email: clientEmail, password, role: "poptavajici" }) });
    await pool.query(
      "UPDATE provider_profiles SET verification_status = 'approved' WHERE user_id = (SELECT id FROM users WHERE email = $1)",
      [providerEmail]
    );

    const chosen = toLocalInput(new Date(Date.now() + 3 * 24 * 3600 * 1000));
    const chosenTime = chosen.slice(11);

    const offer = await provider.request("/api/offers", { method: "POST", body: JSON.stringify({
      title: "TZ test", description: "x", price: "500", city: "Praha",
      durationMinutes: 60, availableAt: chosen }) });

    await client.request("/api/bookings", { method: "POST", body: JSON.stringify({
      offerId: offer.item.id, providerUserId: offer.item.user_id, requestedAt: chosen, note: "x" }) });

    const market = await client.request("/api/market");
    const booking = market.clientBookings.find((item) => item.offer_id === offer.item.id);
    const offerDetail = (await client.request(`/api/offers/${offer.item.id}`)).offer;

    assert.match(formatDateTime(booking.requested_at), new RegExp(chosenTime),
      "rezervace se musí zobrazit v čase, který klient vybral");
    assert.match(formatDateTime(offerDetail.available_at), new RegExp(chosenTime),
      "dostupnost nabídky se musí zobrazit ve stejném čase");
  } finally {
    await pool.query("DELETE FROM users WHERE email LIKE $1", [`tz-%${suffix}@example.com`]);
    server.close();
    await once(server, "close");
  }
});

test("an offer whose slot has passed drops out of the public listing", async () => {
  await initDb({ closePool: false });
  resetRateLimitBuckets();

  const server = startServer({ listenPort: 0, startReminderJobs: false });
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const providerEmail = `tzexp-${suffix}@example.com`;

  try {
    const provider = new SessionClient(baseUrl);
    await provider.request("/api/register", { method: "POST", body: JSON.stringify({
      name: "TZ Exp", email: providerEmail, password: "test1234", role: "nabizejici",
      phone: "+420777111222", city: "Praha", bio: "Barber.", travelKm: 10, serviceArea: "Praha" }) });
    await pool.query(
      "UPDATE provider_profiles SET verification_status = 'approved' WHERE user_id = (SELECT id FROM users WHERE email = $1)",
      [providerEmail]
    );

    const expired = await provider.request("/api/offers", { method: "POST", body: JSON.stringify({
      title: `Prošlá ${suffix}`, description: "x", price: "500", city: "Praha", durationMinutes: 60,
      availableAt: toLocalInput(new Date(Date.now() - 60 * 60 * 1000)) }) });
    const active = await provider.request("/api/offers", { method: "POST", body: JSON.stringify({
      title: `Aktivní ${suffix}`, description: "x", price: "500", city: "Praha", durationMinutes: 60,
      availableAt: toLocalInput(new Date(Date.now() + 48 * 60 * 60 * 1000)) }) });

    const ids = (await provider.request("/api/public-market")).offers.map((item) => item.id);

    assert.equal(ids.includes(expired.item.id), false, "nabídka s prošlým termínem má zmizet");
    assert.equal(ids.includes(active.item.id), true, "budoucí nabídka má zůstat");
  } finally {
    await pool.query("DELETE FROM users WHERE email LIKE $1", [`tzexp-%${suffix}@example.com`]);
    server.close();
    await once(server, "close");
  }
});
