import assert from "node:assert/strict";
import test from "node:test";
import {
  createRateLimitRedisKey,
  createUnavailableRateLimitResult,
  fixedWindowScript,
  getFixedWindowResult,
  parsePositiveIntegerLimit,
} from "../src/lib/rate-limit-core.mjs";

test("uses one atomic Redis script to increment and ensure expiry", () => {
  assert.match(fixedWindowScript, /redis\.call\("INCR"/);
  assert.match(fixedWindowScript, /redis\.call\("EXPIRE"/);
  assert.match(fixedWindowScript, /return \{ count, ttl \}/);
});

test("hashes identities and keeps caller data out of Redis keys", () => {
  const key = createRateLimitRedisKey("ai-api", "clerk-user-sensitive-id");
  assert.match(key, /^ai-api:[a-f0-9]{64}$/);
  assert.equal(key.includes("clerk-user-sensitive-id"), false);
  assert.equal(
    createRateLimitRedisKey("ai-api", "user-1"),
    createRateLimitRedisKey("ai-api", "user-1")
  );
  assert.notEqual(
    createRateLimitRedisKey("ai-api", "user-1"),
    createRateLimitRedisKey("ai-api", "user-2")
  );
});

test("allows requests up to the limit and rejects excess with retry time", () => {
  assert.deepEqual(
    getFixedWindowResult({ count: 3, ttl: 42, limit: 3, nowSeconds: 100 }),
    {
      status: "allowed",
      success: true,
      limit: 3,
      remaining: 0,
      reset: 142,
      retryAfter: 0,
    }
  );
  assert.deepEqual(
    getFixedWindowResult({ count: 4, ttl: 42, limit: 3, nowSeconds: 100 }),
    {
      status: "limited",
      success: false,
      limit: 3,
      remaining: 0,
      reset: 142,
      retryAfter: 42,
    }
  );
});

test("rejects invalid Redis counter and policy values", () => {
  assert.throws(() =>
    getFixedWindowResult({ count: Number.NaN, ttl: 5, limit: 3, nowSeconds: 1 })
  );
  assert.throws(() =>
    getFixedWindowResult({ count: 1, ttl: -1, limit: 3, nowSeconds: 1 })
  );
});

test("accepts configurable positive integer quotas and rejects unsafe values", () => {
  assert.equal(parsePositiveIntegerLimit(undefined, 5), 5);
  assert.equal(parsePositiveIntegerLimit("12", 5), 12);
  assert.throws(() => parsePositiveIntegerLimit("0", 5));
  assert.throws(() => parsePositiveIntegerLimit("1.5", 5));
  assert.throws(() => parsePositiveIntegerLimit("100001", 5));
});

test("Redis outage is represented as unavailable and denied", () => {
  assert.deepEqual(
    createUnavailableRateLimitResult({
      limit: 5,
      windowSeconds: 60,
      nowSeconds: 100,
    }),
    {
      status: "unavailable",
      success: false,
      limit: 5,
      remaining: 0,
      reset: 160,
      retryAfter: 5,
    }
  );
});

