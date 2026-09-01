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
      if (name) {
        const trimmedName = name.trim();
        const trimmedValue = String(value || "").trim();

        if (trimmedValue) {
          this.cookies.set(trimmedName, trimmedValue);
        } else {
          this.cookies.delete(trimmedName);
        }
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

test("password reset requires authenticator verification before changing password when 2FA is enabled", async (t) => {
  await initDb({ closePool: false });

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const email = `password-reset-${suffix}@example.com`;
  const originalPassword = "test1234";
  const newPassword = "newpass123";

  const server = startServer({ listenPort: 0, startReminderJobs: false });
  await once(server, "listening");
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  const client = new SessionClient(baseUrl);
  const freshClient = new SessionClient(baseUrl);

  async function cleanup() {
    await pool.query("DELETE FROM users WHERE email = $1", [email]);
    if (server._bookingReminderTimer) {
      clearInterval(server._bookingReminderTimer);
    }
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }

  t.after(cleanup);

  await client.request("/api/register", {
    method: "POST",
    body: JSON.stringify({
      name: "Reset User",
      email,
      password: originalPassword,
      role: "poptavajici"
    })
  });

  const setup = await client.request("/api/2fa/setup", {
    method: "POST"
  });

  await client.request("/api/2fa/enable", {
    method: "POST",
    body: JSON.stringify({
      token: await otplib.generate({ secret: setup.secret })
    })
  });

  await client.request("/api/logout", {
    method: "POST"
  });

  const requestReset = await freshClient.request("/api/password-reset/request", {
    method: "POST",
    body: JSON.stringify({ email })
  });

  assert.equal(requestReset.deliveryMode, "dev-link");
  assert.equal(typeof requestReset.devResetUrl, "string");

  const resetUrl = new URL(requestReset.devResetUrl);
  const resetToken = resetUrl.searchParams.get("token");
  assert.equal(Boolean(resetToken), true);

  const inspect = await freshClient.request("/api/password-reset/inspect", {
    method: "POST",
    body: JSON.stringify({ token: resetToken })
  });

  assert.equal(inspect.requiresTwoFactor, true);
  assert.equal(inspect.twoFactorVerified, false);

  await assert.rejects(
    () => freshClient.request("/api/password-reset/complete", {
      method: "POST",
      body: JSON.stringify({
        token: resetToken,
        password: newPassword
      })
    }),
    /Nejdřív ověř kód z autentikátoru/
  );

  await freshClient.request("/api/password-reset/verify-2fa", {
    method: "POST",
    body: JSON.stringify({
      token: resetToken,
      code: await otplib.generate({ secret: setup.secret })
    })
  });

  await freshClient.request("/api/password-reset/complete", {
    method: "POST",
    body: JSON.stringify({
      token: resetToken,
      password: newPassword
    })
  });

  await assert.rejects(
    () => freshClient.request("/api/login", {
      method: "POST",
      body: JSON.stringify({
        email,
        password: originalPassword
      })
    }),
    /Špatný e-mail nebo heslo/
  );

  const loginStep = await freshClient.request("/api/login", {
    method: "POST",
    body: JSON.stringify({
      email,
      password: newPassword
    })
  });

  assert.equal(loginStep.requiresTwoFactor, true);
});
