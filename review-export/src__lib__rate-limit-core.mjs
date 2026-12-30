import { createHash } from "node:crypto";

export const fixedWindowScript = `
local count = redis.call("INCR", KEYS[1])
local ttl = redis.call("TTL", KEYS[1])
if ttl < 0 then
  redis.call("EXPIRE", KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return { count, ttl }
`;

export function createRateLimitRedisKey(prefix, identity) {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9:_-]/g, "_");
  const identityHash = createHash("sha256").update(identity).digest("hex");
  return `${safePrefix}:${identityHash}`;
}

export function getFixedWindowResult({ count, ttl, limit, nowSeconds }) {
  if (
    !Number.isSafeInteger(count) ||
    !Number.isFinite(ttl) ||
    ttl < 0 ||
    !Number.isSafeInteger(limit) ||
    limit < 1
  ) {
    throw new Error("Invalid fixed-window rate-limit values.");
  }

  const retryAfter = Math.max(1, ttl);
  return {
    status: count <= limit ? "allowed" : "limited",
    success: count <= limit,
    limit,
    remaining: Math.max(0, limit - count),
    reset: nowSeconds + retryAfter,
    retryAfter: count > limit ? retryAfter : 0,
  };
}

export function parsePositiveIntegerLimit(value, fallback) {
  if (value === undefined || value === "") return fallback;
  if (!/^\d+$/.test(value)) throw new Error("Invalid rate-limit environment value.");
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 100_000) {
    throw new Error("Invalid rate-limit environment value.");
  }
  return parsed;
}

export function createUnavailableRateLimitResult({
  limit,
  windowSeconds,
  nowSeconds,
  retryAfter = 5,
}) {
  return {
    status: "unavailable",
    success: false,
    limit,
    remaining: 0,
    reset: nowSeconds + windowSeconds,
    retryAfter,
  };
}

