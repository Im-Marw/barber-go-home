const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { getFutureLocalDateTime } = require("./helpers/dateFixtures");

process.env.NODE_ENV = "test";
process.env.SESSION_STORE = "memory";
process.env.MAIL_ENABLED = "false";
process.env.EMAIL_VERIFICATION_REQUIRED = "false";
process.env.PHONE_VERIFICATION_DEBUG = "true";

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

test("phone verification marks trust badges and resets after phone change", async (t) => {
  await initDb({ closePool: false });

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const providerEmail = `phone-provider-${suffix}@example.com`;
  const password = "test1234";

  const server = startServer({ listenPort: 0, startReminderJobs: false });
  await once(server, "listening");
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  const provider = new SessionClient(baseUrl);

  async function cleanup() {
    await pool.query("DELETE FROM users WHERE email = $1", [providerEmail]);
    if (server._bookingReminderTimer) {
      clearInterval(server._bookingReminderTimer);
    }
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }

  t.after(cleanup);

  await provider.request("/api/register", {
    method: "POST",
    body: JSON.stringify({
      name: "Phone Provider",
      email: providerEmail,
      password,
      role: "nabizejici",
      phone: "+420777888999",
      city: "Praha",
      bio: "Barber s ověřeným telefonem.",
      travelKm: 10,
      serviceArea: "Praha"
    })
  });

  await pool.query(
    "UPDATE provider_profiles SET verification_status = 'approved' WHERE user_id = (SELECT id FROM users WHERE email = $1)",
    [providerEmail]
  );

  const requestCode = await provider.request("/api/phone-verification/request", {
    method: "POST"
  });
  assert.equal(typeof requestCode.devCode, "string");

  await provider.request("/api/phone-verification/verify", {
    method: "POST",
    body: JSON.stringify({
      code: requestCode.devCode
    })
  });

  const meVerified = await provider.request("/api/me");
  assert.equal(meVerified.user.phoneVerified, true);
  const availableAt = getFutureLocalDateTime({ daysAhead: 7, hour: 10 });

  const offer = await provider.request("/api/offers", {
    method: "POST",
    body: JSON.stringify({
      title: `Phone trust ${suffix}`,
      description: "Test nabídka s trust badge.",
      price: "650",
      serviceCategory: "haircut",
      durationMinutes: "60",
      priceDetails: "Střih 650 Kč",
      clientType: "both",
      city: "Praha",
      availableAt,
      media: []
    })
  });

  const detail = await provider.request(`/api/offers/${offer.item.id}`);
  assert.equal(Boolean(detail.offer.phone_verified_at), true);
  assert.equal(Boolean(detail.offer.email_verified), true);

  await provider.request("/api/profile", {
    method: "PUT",
    body: JSON.stringify({
      phone: "+420777000111",
      profilePhotoUrl: "",
      city: "Praha",
      bio: "Barber s novým telefonem.",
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

  const meAfterPhoneChange = await provider.request("/api/me");
  assert.equal(meAfterPhoneChange.user.phoneVerified, false);
});
