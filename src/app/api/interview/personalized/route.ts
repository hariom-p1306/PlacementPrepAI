import { NextResponse } from "next/server";
import { getCurrentDbUserId } from "@/lib/user";
import { generatePersonalizedQuestions } from "@/lib/personalized-interview";
import { readJsonWithLimit } from "@/lib/request-body.mjs";
import {
  rateLimit,
  rateLimitUnavailableResponse,
  tooManyRequestsResponse,
  configuredRateLimit,
} from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req: Request) {
  try {
    const dbUser = await getCurrentDbUserId();
    if (!dbUser) {
      return NextResponse.json(
        { error: "Unauthorized. Please login first." },
        { status: 401 }
      );
    }

    const limitResult = await rateLimit({
      key: `${dbUser.id}:personalized-interview`,
      prefix: "ai-api",
      limit: configuredRateLimit("RATE_LIMIT_PERSONALIZED_INTERVIEW_PER_MINUTE", 8),
      windowSeconds: 60,
    });
    if (limitResult.status === "unavailable") {
      return rateLimitUnavailableResponse(limitResult);
    }
    if (!limitResult.success) return tooManyRequestsResponse(limitResult);

    const parsedBody = await readJsonWithLimit<Record<string, unknown>>(req, 4 * 1024);
    if (!parsedBody.success) {
      return NextResponse.json(
        { error: parsedBody.error },
        { status: parsedBody.status }
      );
    }

    const prep = await generatePersonalizedQuestions({
      dbUserId: dbUser.id,
      targetRole: typeof parsedBody.data.targetRole === "string"
        ? parsedBody.data.targetRole.trim().slice(0, 120)
        : undefined,
      difficulty: typeof parsedBody.data.difficulty === "string"
        ? parsedBody.data.difficulty
        : "Medium",
      count: typeof parsedBody.data.count === "number" ? parsedBody.data.count : 5,
    });

    return NextResponse.json(prep, { status: 200 });
  } catch (error: unknown) {
    console.error("PERSONALIZED INTERVIEW ERROR:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: "Failed to generate personalized questions." },
      { status: 500 }
    );
  }
}
