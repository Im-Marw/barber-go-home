const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const express = require("express");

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

  async fetch(path, options = {}) {
    const headers = {
      ...(options.headers || {})
    };

    if (this.cookies.size) {
      headers.cookie = this.cookieHeader;
    }

    const response = await fetch(`${this.baseUrl}${path}`, {
      redirect: "manual",
      ...options,
      headers
    });

    this.updateCookies(response);
    return response;
  }

  async request(path, options = {}) {
    const response = await this.fetch(path, {
      headers: {
        "content-type": "application/json",
        ...(options.headers || {})
      },
      ...options
    });
    const text = await response.text();
    const data = text ? JSON.parse(text) : null;

    if (!response.ok) {
      throw new Error(data?.message || `Request failed with ${response.status}`);
    }

    return data;
  }
}

test("Google login creates a verified client account and signs the user in", async (t) => {
  await initDb({ closePool: false });

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const googleEmail = `google-flow-${suffix}@example.com`;
  const googleSub = `google-sub-${suffix}`;
  const googleCode = `google-code-${suffix}`;
  const googleAccessToken = `google-access-${suffix}`;
  const base64Url = (value) => Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
  const idToken = [
    base64Url({ alg: "none", typ: "JWT" }),
    base64Url({
      iss: "https://accounts.google.com",
      sub: googleSub,
      aud: "test-google-client-id",
      exp: Math.floor(Date.now() / 1000) + 3600,
      iat: Math.floor(Date.now() / 1000),
      email: googleEmail,
      email_verified: true,
      name: "Google Flow User"
    }),
    ""
  ].join(".");

  const oauthApp = express();
  oauthApp.use(express.urlencoded({ extended: false }));

  oauthApp.post("/token", (req, res) => {
    if (req.body.code !== googleCode) {
      return res.status(400).json({
        error: "invalid_grant"
      });
    }

    return res.json({
      access_token: googleAccessToken,
      id_token: idToken,
      token_type: "Bearer",
      expires_in: 3600
    });
  });

  oauthApp.get("/userinfo", (req, res) => {
    const authHeader = String(req.headers.authorization || "");

    if (authHeader !== `Bearer ${googleAccessToken}`) {
      return res.status(401).json({
        error: "invalid_token"
      });
    }

    return res.json({
      sub: googleSub,
      email: googleEmail,
      email_verified: true,
      name: "Google Flow User"
    });
  });

  const oauthServer = oauthApp.listen(0);
  await once(oauthServer, "listening");
  const oauthPort = oauthServer.address().port;
  const oauthBaseUrl = `http://127.0.0.1:${oauthPort}`;

  process.env.GOOGLE_CLIENT_ID = "test-google-client-id";
  process.env.GOOGLE_CLIENT_SECRET = "test-google-client-secret";
  process.env.GOOGLE_AUTH_URL = `${oauthBaseUrl}/authorize`;
  process.env.GOOGLE_TOKEN_URL = `${oauthBaseUrl}/token`;
  process.env.GOOGLE_USERINFO_URL = `${oauthBaseUrl}/userinfo`;

  const server = startServer({ listenPort: 0, startReminderJobs: false });
  await once(server, "listening");
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  process.env.GOOGLE_REDIRECT_URI = `${baseUrl}/api/auth/google/callback`;

  const client = new SessionClient(baseUrl);

  async function cleanup() {
    await pool.query("DELETE FROM users WHERE email = $1", [googleEmail]);
    await new Promise((resolve, reject) => oauthServer.close((error) => (error ? reject(error) : resolve())));
    if (server._bookingReminderTimer) {
      clearInterval(server._bookingReminderTimer);
    }
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }

  t.after(cleanup);

  const startResponse = await client.fetch("/api/auth/google/start?next=/profil");
  assert.equal(startResponse.status, 302);
  const startLocation = startResponse.headers.get("location");
  assert.equal(Boolean(startLocation), true);

  const authUrl = new URL(startLocation);
  assert.equal(authUrl.origin, oauthBaseUrl);
  const state = authUrl.searchParams.get("state");
  assert.equal(Boolean(state), true);

  const callbackResponse = await client.fetch(`/api/auth/google/callback?code=${encodeURIComponent(googleCode)}&state=${encodeURIComponent(state)}`);
  assert.equal(callbackResponse.status, 302);
  assert.equal(callbackResponse.headers.get("location"), "/profil");

  const me = await client.request("/api/me");
  assert.equal(me.authenticated, true);
  assert.equal(me.user.email, googleEmail);
  assert.equal(me.user.role, "poptavajici");
  assert.equal(me.user.emailVerified, true);

  const dbUser = await pool.query("SELECT email, google_sub, email_verified_at FROM users WHERE email = $1", [googleEmail]);
  assert.equal(dbUser.rows[0]?.google_sub, googleSub);
  assert.equal(Boolean(dbUser.rows[0]?.email_verified_at), true);
});
