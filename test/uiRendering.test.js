const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// public/js/shared.js je běžný prohlížečový skript, ne modul. Načteme ho v sandboxu
// s minimálním stubem DOM — na čisté renderovací funkce žádný jsdom nepotřebujeme.
function loadAppShared() {
  const noop = () => {};
  const element = {
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    style: {},
    dataset: {},
    setAttribute: noop,
    removeAttribute: noop,
    getAttribute: () => null,
    addEventListener: noop,
    removeEventListener: noop,
    appendChild: noop,
    remove: noop,
    closest: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    focus: noop,
    innerHTML: "",
    textContent: ""
  };

  const documentStub = {
    documentElement: element,
    body: element,
    head: element,
    readyState: "complete",
    createElement: () => ({ ...element, style: {}, dataset: {} }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: noop,
    removeEventListener: noop
  };

  const storage = new Map();
  const windowStub = {
    appShared: {},
    document: documentStub,
    localStorage: {
      getItem: (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: (key) => storage.delete(key)
    },
    location: { href: "http://localhost/", pathname: "/", search: "" },
    matchMedia: () => ({ matches: false, addEventListener: noop, addListener: noop }),
    addEventListener: noop,
    removeEventListener: noop,
    setTimeout: noop,
    clearTimeout: noop,
    scrollTo: noop,
    scrollY: 0,
    innerHeight: 800,
    fetch: async () => ({ ok: true, json: async () => ({}) })
  };

  const sandbox = {
    window: windowStub,
    document: documentStub,
    navigator: { userAgent: "node", geolocation: undefined },
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Headers,
    URL,
    URLSearchParams,
    fetch: windowStub.fetch,
    localStorage: windowStub.localStorage
  };
  sandbox.globalThis = sandbox;

  const source = fs.readFileSync(path.join(__dirname, "..", "public", "js", "shared.js"), "utf8");
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox, { filename: "shared.js" });

  return windowStub.appShared;
}

const appShared = loadAppShared();
const XSS = '<script>alert("xss")</script>';

test("shared.js exposes the rendering helpers the pages rely on", () => {
  ["escapeHtml", "renderMarketCard", "renderBookingCard", "renderRating", "formatDateTime",
    "getBookingPaymentStatusLabel", "getBookingPaymentBadgeClass"]
    .forEach((name) => assert.equal(typeof appShared[name], "function", `chybí ${name}`));
});

test("escapeHtml neutralises every HTML-significant character", () => {
  assert.equal(appShared.escapeHtml('<a href="x">&\'</a>'),
    "&lt;a href=&quot;x&quot;&gt;&amp;&#039;&lt;/a&gt;");
  assert.equal(appShared.escapeHtml(null), "");
  assert.equal(appShared.escapeHtml(undefined), "");
  assert.equal(appShared.escapeHtml(0), "0");
  // & se musí nahradit první, jinak by vzniklo dvojité escapování.
  assert.equal(appShared.escapeHtml("&lt;"), "&amp;lt;");
});

test("renderMarketCard escapes attacker-controlled offer fields", () => {
  const html = appShared.renderMarketCard(
    {
      id: 1,
      title: XSS,
      description: `popis ${XSS}`,
      author_name: XSS,
      city: XSS,
      service_area: XSS,
      price: 500,
      created_at: "2026-09-01T10:00:00.000Z"
    },
    "offer"
  );

  assert.ok(!html.includes("<script>"), "název ani popis se nesmí dostat ven nezescapovaný");
  assert.ok(html.includes("&lt;script&gt;"));
});

test("renderMarketCard escapes attacker-controlled request fields", () => {
  const html = appShared.renderMarketCard(
    { id: 2, title: XSS, description: XSS, author_name: XSS, budget: 300 },
    "request"
  );

  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("&lt;script&gt;"));
});

test("renderBookingCard escapes names and notes", () => {
  const html = appShared.renderBookingCard(
    {
      id: 7,
      offer_title: XSS,
      client_name: XSS,
      provider_name: XSS,
      note: XSS,
      status: "confirmed",
      payment_status: "requires_payment",
      requested_at: "2026-09-10T09:00:00.000Z"
    },
    "client"
  );

  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("&lt;script&gt;"));
});

test("renderRating covers the whole 0-5 range and empty state", () => {
  assert.match(appShared.renderRating(null, 0), /Zatím bez hodnocení/);
  assert.match(appShared.renderRating(0, 0), /Zatím bez hodnocení/);

  for (let rating = 1; rating <= 5; rating += 1) {
    const html = appShared.renderRating(rating, 3);
    assert.equal((html.match(/★/g) || []).length, rating, `${rating} plných hvězd`);
    assert.equal((html.match(/☆/g) || []).length, 5 - rating);
  }

  // Hodnoty mimo rozsah se ořežou, ne aby rozbily počet hvězd.
  assert.equal((appShared.renderRating(9, 1).match(/★/g) || []).length, 5);
  assert.equal((appShared.renderRating(-3, 1).match(/☆/g) || []).length, 5);
});

test("payment status labels and badges handle every stored state", () => {
  ["requires_payment", "paid", "failed", "refunded"].forEach((status) => {
    assert.ok(appShared.getBookingPaymentStatusLabel(status).length > 0, status);
    assert.ok(appShared.getBookingPaymentBadgeClass(status).length > 0, status);
  });

  // Stavy bez platby a neznámé hodnoty vrací prázdný řetězec — badge se nevykreslí.
  ["not_required", "nesmysl", undefined, null].forEach((status) => {
    assert.equal(appShared.getBookingPaymentStatusLabel(status), "");
    assert.equal(appShared.getBookingPaymentBadgeClass(status), "");
  });
});
