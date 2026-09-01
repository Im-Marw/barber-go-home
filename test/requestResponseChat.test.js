const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");

process.env.NODE_ENV = "test";
process.env.SESSION_STORE = "memory";
process.env.MAIL_ENABLED = "false";
process.env.EMAIL_VERIFICATION_REQUIRED = "false";

const { pool } = require("../src/db");
const { initDb } = require("../src/db/initDb");
const { startServer } = require("../src/server");
const { resetRateLimitBuckets } = require("../src/middleware/rateLimit");

class SessionClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.cookies = new Map();
  }

  updateCookies(response) {
    const setCookie = response.headers.getSetCookie ? response.headers.getSetCookie() : [];
    setCookie.forEach((item) => {
      const [pair] = String(item).split(";");
      const separator = pair.indexOf("=");
      if (separator > 0) {
        this.cookies.set(pair.slice(0, separator).trim(), pair.slice(separator + 1).trim());
      }
    });
  }

  async raw(path, options = {}) {
    const headers = { "content-type": "application/json", ...(options.headers || {}) };
    if (this.cookies.size) {
      headers.cookie = [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    }

    const response = await fetch(`${this.baseUrl}${path}`, { ...options, headers });
    this.updateCookies(response);
    const text = await response.text();
    return { status: response.status, data: text ? JSON.parse(text) : null };
  }

  async request(path, options = {}) {
    const result = await this.raw(path, options);
    if (result.status >= 400) {
      throw new Error(result.data?.message || `Request failed with ${result.status}`);
    }
    return result.data;
  }
}

test("a barber and a request author can chat through a request response", async () => {
  await initDb({ closePool: false });
  resetRateLimitBuckets();

  const server = startServer({ listenPort: 0, startReminderJobs: false });
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const password = "test1234";
  const clientEmail = `respchat-client-${suffix}@example.com`;
  const providerEmail = `respchat-provider-${suffix}@example.com`;
  const outsiderEmail = `respchat-outsider-${suffix}@example.com`;

  const client = new SessionClient(baseUrl);
  const provider = new SessionClient(baseUrl);
  const outsider = new SessionClient(baseUrl);

  try {
    await client.request("/api/register", {
      method: "POST",
      body: JSON.stringify({ name: "Zadavatel", email: clientEmail, password, role: "poptavajici" })
    });
    await provider.request("/api/register", {
      method: "POST",
      body: JSON.stringify({
        name: "Barber", email: providerEmail, password, role: "nabizejici",
        phone: "+420777111222", city: "Praha", bio: "Barber.", travelKm: 10, serviceArea: "Praha"
      })
    });
    await outsider.request("/api/register", {
      method: "POST",
      body: JSON.stringify({ name: "Cizí", email: outsiderEmail, password, role: "poptavajici" })
    });

    await pool.query(
      "UPDATE provider_profiles SET verification_status = 'approved' WHERE user_id = (SELECT id FROM users WHERE email = $1)",
      [providerEmail]
    );

    const request = await client.request("/api/requests", {
      method: "POST",
      body: JSON.stringify({ title: "Střih doma", description: "Potřebuju střih.", budget: "500", city: "Praha" })
    });
    const requestId = request.item.id;

    const offer = await provider.request("/api/offers", {
      method: "POST",
      body: JSON.stringify({
        title: "Střih u tebe doma", description: "Přijedu.", price: "500",
        city: "Praha", durationMinutes: 60
      })
    });

    await provider.request(`/api/requests/${requestId}/respond`, {
      method: "POST",
      body: JSON.stringify({ offerId: offer.item.id, message: "Můžu zítra." })
    });

    const responseId = (await pool.query(
      "SELECT id FROM request_responses WHERE request_id = $1", [requestId]
    )).rows[0].id;

    // Barber otevře chat ke své odpovědi.
    const opened = await provider.request("/api/conversations", {
      method: "POST",
      body: JSON.stringify({ responseId })
    });
    assert.ok(opened.conversation.id);
    assert.equal(opened.conversation.request_response_id, responseId);
    assert.equal(opened.conversation.booking_id, null);

    // Zadavatel dostane tu samou konverzaci, ne novou.
    const reopened = await client.request("/api/conversations", {
      method: "POST",
      body: JSON.stringify({ responseId })
    });
    assert.equal(reopened.conversation.id, opened.conversation.id);

    await provider.request(`/api/conversations/${opened.conversation.id}/messages`, {
      method: "POST",
      body: JSON.stringify({ body: "Dobrý den, můžu zítra v 10." })
    });

    const thread = await client.request(`/api/conversations/${opened.conversation.id}/messages`);
    assert.equal(thread.messages.length, 1);
    assert.equal(thread.messages[0].body, "Dobrý den, můžu zítra v 10.");

    // Konverzace se objeví ve výpisu obou stran.
    const clientList = await client.request("/api/conversations");
    assert.ok(clientList.conversations.some((item) => item.id === opened.conversation.id));

    // Nikdo třetí se dovnitř nedostane.
    await assert.rejects(
      () => outsider.request("/api/conversations", { method: "POST", body: JSON.stringify({ responseId }) }),
      /Chat můžeš otevřít jen u odpovědi na svoji poptávku\./
    );
    const outsiderRead = await outsider.raw(`/api/conversations/${opened.conversation.id}/messages`);
    assert.ok(outsiderRead.status >= 400, "cizí uživatel nesmí číst konverzaci");

    // Rezervace i odpověď zároveň je nejednoznačné zadání.
    await assert.rejects(
      () => provider.request("/api/conversations", {
        method: "POST",
        body: JSON.stringify({ responseId, bookingId: 1 })
      }),
      /Vyber platnou rezervaci nebo odpověď na poptávku pro chat\./
    );
  } finally {
    await pool.query("DELETE FROM users WHERE email LIKE $1", [`respchat-%${suffix}@example.com`]);
    server.close();
    await once(server, "close");
  }
});
