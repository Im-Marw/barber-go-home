const buckets = new Map();
const sweepIntervalMs = 5 * 60 * 1000;

let sweepTimer = null;

function now() {
  return Date.now();
}

function cleanupBucket(bucket, windowMs) {
  const threshold = now() - windowMs;
  bucket.hits = bucket.hits.filter((timestamp) => timestamp > threshold);
}

function sweepExpiredBuckets() {
  for (const [identifier, bucket] of buckets) {
    cleanupBucket(bucket, bucket.windowMs);

    if (bucket.hits.length === 0) {
      buckets.delete(identifier);
    }
  }
}

function ensureSweepTimer() {
  if (sweepTimer) {
    return;
  }

  sweepTimer = setInterval(sweepExpiredBuckets, sweepIntervalMs);

  // Ať timer nedrží process (ani testy) naživu.
  if (typeof sweepTimer.unref === "function") {
    sweepTimer.unref();
  }
}

function getClientIdentifier(req) {
  return String(
    req.ip
    || req.headers["x-forwarded-for"]
    || req.sessionID
    || "unknown"
  );
}

function createRateLimitMiddleware({
  keyPrefix,
  windowMs,
  maxRequests,
  message
}) {
  ensureSweepTimer();

  return function rateLimitMiddleware(req, res, next) {
    const identifier = `${keyPrefix}:${getClientIdentifier(req)}`;
    const bucket = buckets.get(identifier) || { hits: [], windowMs };

    bucket.windowMs = windowMs;
    cleanupBucket(bucket, windowMs);
    bucket.hits.push(now());
    buckets.set(identifier, bucket);

    if (bucket.hits.length > maxRequests) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((bucket.hits[0] + windowMs - now()) / 1000)
      );

      res.setHeader("Retry-After", String(retryAfterSeconds));
      return res.status(429).json({
        message: message || "Zkus to prosím za chvíli znovu."
      });
    }

    return next();
  };
}

function countRateLimitBuckets() {
  return buckets.size;
}

function resetRateLimitBuckets() {
  buckets.clear();
}

module.exports = {
  countRateLimitBuckets,
  createRateLimitMiddleware,
  resetRateLimitBuckets,
  sweepExpiredBuckets
};
