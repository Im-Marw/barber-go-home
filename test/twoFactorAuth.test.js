const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const otplib = require("otplib");

process.env.NODE_ENV = "test";
process.env.SESSION_STORE = "memory";
process.env.MAIL_ENABLED = "false";
process.env.EMAIL_VERIFICATION_REQUIRED = "false";
process.env.ADMIN_EMAILS = "admin-2fa@example.com";

const { pool } = require("../src/db");
const { initDb } = require("../src/db/initDb");
const { startServer } = require("../src/server");
const { resetRateLimitBuckets } = require("../src/middleware/rateLimit");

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

  copyCookieFrom(otherClient, cookieName) {
    const value = otherClient.cookies.get(cookieName);

    if (value) {
      this.cookies.set(cookieName, value);
    }
  }
}

test("TOTP 2FA works for login and writes admin audit logs", async (t) => {
  await initDb({ closePool: false });

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const userEmail = `user-2fa-${suffix}@example.com`;
  const adminEmail = "admin-2fa@example.com";
  const password = "test1234";

  const server = startServer({ listenPort: 0, startReminderJobs: false });
  await once(server, "listening");
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  const userClient = new SessionClient(baseUrl);
  const trustedDeviceClient = new SessionClient(baseUrl);
  const freshDeviceClient = new SessionClient(baseUrl);
  const adminClient = new SessionClient(baseUrl);

  async function cleanup() {
    await pool.query("DELETE FROM admin_audit_logs WHERE admin_email = $1", [adminEmail]);
    await pool.query("DELETE FROM users WHERE email = ANY($1::text[])", [[userEmail, adminEmail]]);
    if (server._bookingReminderTimer) {
      clearInterval(server._bookingReminderTimer);
    }
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }

  t.after(cleanup);

  await userClient.request("/api/register", {
    method: "POST",
    body: JSON.stringify({
      name: "2FA User",
      email: userEmail,
      password,
      role: "poptavajici"
    })
  });

  await adminClient.request("/api/register", {
    method: "POST",
    body: JSON.stringify({
      name: "2FA Admin",
      email: adminEmail,
      password,
      role: "poptavajici"
    })
  });

  const setup = await userClient.request("/api/2fa/setup", {
    method: "POST"
  });
  assert.equal(typeof setup.secret, "string");
  assert.equal(String(setup.qrCodeDataUrl).startsWith("data:image/png;base64,"), true);

  const setupToken = await otplib.generate({ secret: setup.secret });
  await userClient.request("/api/2fa/enable", {
    method: "POST",
    body: JSON.stringify({ token: setupToken })
  });

  const meWithTwoFactor = await userClient.request("/api/me");
  assert.equal(meWithTwoFactor.user.twoFactorEnabled, true);

  await userClient.request("/api/logout", {
    method: "POST"
  });

  const loginStep = await userClient.request("/api/login", {
    method: "POST",
    body: JSON.stringify({
      email: userEmail,
      password
    })
  });
  assert.equal(loginStep.requiresTwoFactor, true);

  const meDuringPending2fa = await fetch(`${baseUrl}/api/me`, {
    headers: {
      cookie: userClient.cookieHeader
    }
  });
  assert.equal(meDuringPending2fa.status, 401);

  const loginToken = await otplib.generate({ secret: setup.secret });
  const verifiedLogin = await userClient.request("/api/2fa/login-verify", {
    method: "POST",
    body: JSON.stringify({ token: loginToken, trustDevice: true })
  });
  assert.equal(verifiedLogin.requiresEmailVerification, false);
  assert.equal(verifiedLogin.trustedDevice, true);

  const meAfter2fa = await userClient.request("/api/me");
  assert.equal(meAfter2fa.user.email, userEmail);
  assert.equal(meAfter2fa.user.twoFactorEnabled, true);

  trustedDeviceClient.copyCookieFrom(userClient, "marketplace.2fa_trust");

  await userClient.request("/api/logout", {
    method: "POST"
  });

  const trustedLogin = await trustedDeviceClient.request("/api/login", {
    method: "POST",
    body: JSON.stringify({
      email: userEmail,
      password
    })
  });
  assert.equal(Boolean(trustedLogin.requiresTwoFactor), false);
  assert.equal(trustedLogin.trustedDevice, true);

  const freshDeviceLogin = await freshDeviceClient.request("/api/login", {
    method: "POST",
    body: JSON.stringify({
      email: userEmail,
      password
    })
  });
  assert.equal(freshDeviceLogin.requiresTwoFactor, true);

  await trustedDeviceClient.request("/api/logout", {
    method: "POST"
  });

  const disableToken = await otplib.generate({ secret: setup.secret });
  await freshDeviceClient.request("/api/2fa/login-verify", {
    method: "POST",
    body: JSON.stringify({ token: disableToken })
  });

  // Vypnutí 2FA vyžaduje i heslo — samotný TOTP kód nestačí.
  await assert.rejects(
    () => freshDeviceClient.request("/api/2fa/disable", {
      method: "POST",
      body: JSON.stringify({ token: disableToken })
    }),
    /Pro vypnutí 2FA zadej i svoje heslo\./
  );

  resetRateLimitBuckets();

  await assert.rejects(
    () => freshDeviceClient.request("/api/2fa/disable", {
      method: "POST",
      body: JSON.stringify({ token: disableToken, password: "spatne-heslo" })
    }),
    /Heslo nesedí\./
  );

  resetRateLimitBuckets();

  await freshDeviceClient.request("/api/2fa/disable", {
    method: "POST",
    body: JSON.stringify({ token: disableToken, password })
  });

  const meAfterDisable = await freshDeviceClient.request("/api/me");
  assert.equal(meAfterDisable.user.twoFactorEnabled, false);

  resetRateLimitBuckets();

  const adminSetup = await adminClient.request("/api/2fa/setup", {
    method: "POST"
  });
  const adminEnableToken = await otplib.generate({ secret: adminSetup.secret });
  await adminClient.request("/api/2fa/enable", {
    method: "POST",
    body: JSON.stringify({ token: adminEnableToken })
  });
  const adminDisableToken = await otplib.generate({ secret: adminSetup.secret });
  await adminClient.request("/api/2fa/disable", {
    method: "POST",
    body: JSON.stringify({ token: adminDisableToken, password })
  });

  const auditRows = await pool.query(
    `
      SELECT action_type
      FROM admin_audit_logs
      WHERE admin_email = $1
      ORDER BY created_at ASC
    `,
    [adminEmail]
  );

  assert.deepEqual(
    auditRows.rows.map((row) => row.action_type),
    ["two_factor_enabled", "two_factor_disabled"]
  );
});
