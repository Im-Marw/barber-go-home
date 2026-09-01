const test = require("node:test");
const assert = require("node:assert/strict");

const {
  countRateLimitBuckets,
  createRateLimitMiddleware,
  resetRateLimitBuckets,
  sweepExpiredBuckets
} = require("../src/middleware/rateLimit");

test("createRateLimitMiddleware blocks requests above configured limit", () => {
  resetRateLimitBuckets();

  const middleware = createRateLimitMiddleware({
    keyPrefix: "test-limit",
    windowMs: 60 * 1000,
    maxRequests: 2,
    message: "Too many"
  });

  const req = {
    ip: "127.0.0.1",
    headers: {},
    sessionID: "session-1"
  };

  function createResponseCapture() {
    return {
      statusCode: 200,
      headers: {},
      body: null,
      setHeader(name, value) {
        this.headers[name] = value;
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        return this;
      }
    };
  }

  let nextCalls = 0;
  const next = () => {
    nextCalls += 1;
  };

  middleware(req, createResponseCapture(), next);
  middleware(req, createResponseCapture(), next);
  const blockedRes = createResponseCapture();
  middleware(req, blockedRes, next);

  assert.equal(nextCalls, 2);
  assert.equal(blockedRes.statusCode, 429);
  assert.equal(blockedRes.body.message, "Too many");
  assert.equal(Boolean(blockedRes.headers["Retry-After"]), true);
});

test("sweepExpiredBuckets removes buckets whose window has elapsed", () => {
  resetRateLimitBuckets();

  const middleware = createRateLimitMiddleware({
    keyPrefix: "sweep-test",
    windowMs: 20,
    maxRequests: 5
  });

  const res = {
    setHeader() {},
    status() { return this; },
    json() { return this; }
  };

  for (let i = 0; i < 3; i += 1) {
    middleware({ ip: `10.0.0.${i}`, headers: {}, sessionID: `s-${i}` }, res, () => {});
  }

  assert.equal(countRateLimitBuckets(), 3);

  sweepExpiredBuckets();
  assert.equal(countRateLimitBuckets(), 3, "čerstvé buckety sweep nesmí smazat");

  const expired = Date.now() + 50;
  while (Date.now() < expired) {
    // busy wait, ať test nezávisí na timerech
  }

  sweepExpiredBuckets();
  assert.equal(countRateLimitBuckets(), 0, "prošlé buckety musí z mapy zmizet");
});
