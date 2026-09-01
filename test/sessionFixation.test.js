const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const otplib = require("otplib");

process.env.NODE_ENV = "test";
process.env.SESSION_STORE = "memory";
process.env.MAIL_ENABLED = "false";
process.env.EMAIL_VERIFICATION_REQUIRED = "false";

const { pool } = require("../src/db");
const { initDb } = require("../src/db/initDb");
const { startServer } = require("../src/server");
const { resetRateLimitBuckets } = require("../src/middleware/rateLimit");

const SESSION_COOKIE = process.env.SESSION_NAME || "marketplace.sid";

class SessionClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.cookies = new Map();
  }

  get sessionId() {
    return this.cookies.get(SESSION_COOKIE) || null;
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
      headers.cookie = [...this.cookies.entries()].map(([key, value]) => `${key}=${value}`).join("; ");
    }

    const response = await fetch(`${this.baseUrl}${path}`, { ...options, headers, redirect: "manual" });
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

test("login and 2FA verification rotate the session id", async () => {
  await initDb({ closePool: false });
  resetRateLimitBuckets();

  const server = startServer({ listenPort: 0, startReminderJobs: false });
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const email = `fixation-${suffix}@example.com`;
  const password = "test1234";

  try {
    const owner = new SessionClient(baseUrl);
    const registerSessionId = await owner
      .request("/api/register", {
        method: "POST",
        body: JSON.stringify({ name: "Fixation", email, password, role: "poptavajici" })
      })
      .then(() => owner.sessionId);

    assert.ok(registerSessionId, "registrace má vydat session cookie");

    await owner.request("/api/logout", { method: "POST" });
    await owner.request("/api/login", { method: "POST", body: JSON.stringify({ email, password }) });
    assert.notEqual(owner.sessionId, registerSessionId, "přihlášení musí vydat nové session id");

    // Zapneme 2FA, aby vznikla mezifáze "čeká na kód" — tu jde oběti podstrčit.
    const setup = await owner.request("/api/2fa/setup", {
      method: "POST",
      body: JSON.stringify({ password })
    });
    await owner.request("/api/2fa/enable", {
      method: "POST",
      body: JSON.stringify({ token: await otplib.generate({ secret: setup.secret }) })
    });
    await owner.request("/api/logout", { method: "POST" });

    const victim = new SessionClient(baseUrl);
    const pendingLogin = await victim.request("/api/login", {
      method: "POST",
      body: JSON.stringify({ email, password })
    });
    assert.equal(pendingLogin.requiresTwoFactor, true);

    const pendingSessionId = victim.sessionId;
    assert.ok(pendingSessionId, "pending 2FA fáze má vlastní session cookie");

    // Útočník drží kopii cookie z pending fáze.
    const attacker = new SessionClient(baseUrl);
    attacker.cookies.set(SESSION_COOKIE, pendingSessionId);

    await victim.request("/api/2fa/login-verify", {
      method: "POST",
      body: JSON.stringify({ token: await otplib.generate({ secret: setup.secret }), trustDevice: false })
    });

    assert.notEqual(victim.sessionId, pendingSessionId, "dokončení 2FA musí vydat nové session id");

    const attackerMe = await attacker.raw("/api/me");
    assert.equal(attackerMe.status, 401, "podstrčená cookie nesmí být po přihlášení platná");

    const victimMe = await victim.raw("/api/me");
    assert.equal(victimMe.status, 200);
    assert.equal(victimMe.data.authenticated, true);
  } finally {
    await pool.query("DELETE FROM users WHERE email = $1", [email]);
    server.close();
    await once(server, "close");
  }
});
