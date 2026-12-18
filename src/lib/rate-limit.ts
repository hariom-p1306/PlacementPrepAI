import { NextResponse } from "next/server";
import { safeRedis } from "@/lib/redis";
import {
  createRateLimitRedisKey,
  createUnavailableRateLimitResult,
  fixedWindowScript,
  getFixedWindowResult,
  parsePositiveIntegerLimit,
} from "@/lib/rate-limit-core.mjs";

type RateLimitInput = {
  /** Stable identity, normally a Clerk or database user ID. */
  key: string;
  limit?: number;
  windowSeconds?: number;
  prefix?: string;
};

export type RateLimitResult = {
  status: "allowed" | "limited" | "unavailable";
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
  retryAfter: number;
};

/** Read a positive integer quota override; invalid values fail closed. */
export function configuredRateLimit(name: string, fallback: number) {
  return parsePositiveIntegerLimit(process.env[name], fallback);
}

function unavailableResult(limit: number, windowSeconds: number): RateLimitResult {
  return createUnavailableRateLimitResult({
    limit,
    windowSeconds,
    nowSeconds: Math.floor(Date.now() / 1000),
  }) as RateLimitResult;
}

export async function rateLimit({
  key,
  limit = 10,
  windowSeconds = 60,
  prefix = "rate-limit",
}: RateLimitInput): Promise<RateLimitResult> {
  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    !Number.isSafeInteger(windowSeconds) ||
    windowSeconds < 1 ||
    !key.trim()
  ) {
    throw new Error("Invalid rate-limit configuration.");
  }

  // Do not store raw user IDs or caller-controlled strings in Redis keys.
  const redisKey = createRateLimitRedisKey(prefix, key);
  const fallback = unavailableResult(limit, windowSeconds);

  return safeRedis<RateLimitResult>(
    async (client) => {
      const [rawCount, rawTtl] = (await client.eval(
        fixedWindowScript,
        1,
        redisKey,
        String(windowSeconds)
      )) as [number | string, number | string];
      const count = Number(rawCount);
      const ttl = Number(rawTtl);

      if (!Number.isSafeInteger(count) || !Number.isFinite(ttl) || ttl < 0) {
        throw new Error("Invalid Redis rate-limit response.");
      }

      return getFixedWindowResult({
        count,
        ttl,
        limit,
        nowSeconds: Math.floor(Date.now() / 1000),
      }) as RateLimitResult;
    },
    fallback,
    1500
  );
}

export function rateLimitHeaders(result: RateLimitResult) {
  return {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(result.reset),
    ...(result.retryAfter > 0
      ? { "Retry-After": String(result.retryAfter) }
      : {}),
  };
}

export function tooManyRequestsResponse(
  result: RateLimitResult,
  responseFields: Record<string, unknown> = {}
) {
  return NextResponse.json(
    {
      error: "Too many requests. Please try again after some time.",
      ...responseFields,
      retryAfter: result.retryAfter,
    },
    {
      status: 429,
      headers: rateLimitHeaders(result),
    }
  );
}

export function rateLimitUnavailableResponse(
  result: RateLimitResult,
  responseFields: Record<string, unknown> = {}
) {
  return NextResponse.json(
    {
      error: "Rate limiting is temporarily unavailable. Please retry shortly.",
      ...responseFields,
    },
    {
      status: 503,
      headers: rateLimitHeaders(result),
    }
  );
}
