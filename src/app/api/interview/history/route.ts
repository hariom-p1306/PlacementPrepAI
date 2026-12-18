
import { NextResponse } from "next/server";
import { getCurrentDbUserId } from "@/lib/user";
import { prisma } from "@/lib/prisma";
import {
  rateLimit,
  rateLimitUnavailableResponse,
  tooManyRequestsResponse,
  configuredRateLimit,
} from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 10;

function getErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return "Unknown error occurred.";
}

export async function GET() {
  const requestStart = performance.now();

  try {
    // 1. Authentication + DB user lookup
    const authStart = performance.now();

    const dbUser = await getCurrentDbUserId();

    const authDbMs = performance.now() - authStart;

    if (!dbUser) {
      console.log("[INTERVIEW HISTORY TIMING]", {
        authDbMs: Number(authDbMs.toFixed(2)),
        totalMs: Number(
          (performance.now() - requestStart).toFixed(2)
        ),
      });

      return NextResponse.json(
        { error: "Unauthorized. Please login first." },
        { status: 401 }
      );
    }

    // 2. Redis rate limiter
    const redisStart = performance.now();

    const limitResult = await rateLimit({
      key: `${dbUser.id}:interview-history`,
      prefix: "read-api",
      limit: configuredRateLimit(
        "RATE_LIMIT_INTERVIEW_HISTORY_PER_MINUTE",
        60
      ),
      windowSeconds: 60,
    });

    const redisMs = performance.now() - redisStart;

    if (limitResult.status === "unavailable") {
      return rateLimitUnavailableResponse(limitResult, {
        sessions: [],
      });
    }

    if (!limitResult.success) {
      return tooManyRequestsResponse(limitResult, {
        sessions: [],
      });
    }

    // 3. Prisma database query
    const prismaStart = performance.now();

    const sessions = await prisma.interviewSession.findMany({
      where: {
        userId: dbUser.id,
        completedAt: {
          not: null,
        },
      },
      orderBy: {
        completedAt: "desc",
      },
      take: 30,
      select: {
        id: true,
        interviewType: true,
        topic: true,
        difficulty: true,
        totalScore: true,
        averageScore: true,
        startedAt: true,
        completedAt: true,
        answers: {
          orderBy: {
            createdAt: "asc",
          },
          select: {
            id: true,
            question: true,
            answer: true,
            score: true,
            strengths: true,
            weaknesses: true,
            improvementTips: true,
            idealAnswer: true,
            createdAt: true,
          },
        },
      },
    });

    const prismaMs = performance.now() - prismaStart;

    // 4. Total API execution timing
    const totalMs = performance.now() - requestStart;

    console.log("[INTERVIEW HISTORY TIMING]", {
      authDbMs: Number(authDbMs.toFixed(2)),
      redisMs: Number(redisMs.toFixed(2)),
      prismaMs: Number(prismaMs.toFixed(2)),
      totalMs: Number(totalMs.toFixed(2)),
      sessionsCount: sessions.length,
    });

    return NextResponse.json(
      {
        sessions,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    console.error("INTERVIEW HISTORY API ERROR:", getErrorMessage(error));

    return NextResponse.json(
      {
        sessions: [],
        error: getErrorMessage(error),
      },
      { status: 200 }
    );
  }
}
