import { NextResponse } from "next/server";
import { getCurrentDbUserId } from "@/lib/user";
import { createInterviewSession } from "@/lib/interview-history";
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

/**
 * Starts a live spoken interview room for HR/DBMS/OOPS.
 * Creates a real InterviewSession (so /api/interview/evaluate can persist answers)
 * and returns up to 3 resume/JD-grounded questions when available.
 */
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
      key: `${dbUser.id}:live-room`,
      prefix: "ai-api",
      limit: configuredRateLimit("RATE_LIMIT_LIVE_ROOM_PER_MINUTE", 10),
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

    const body = parsedBody.data;
    const interviewType = typeof body.interviewType === "string" ? body.interviewType.trim().toUpperCase() : "HR";
    const topic = typeof body.topic === "string" ? body.topic.trim().slice(0, 80) : null;
    const difficulty = ["Easy", "Medium", "Hard"].includes(String(body.difficulty))
      ? String(body.difficulty)
      : "Easy";
    const useResume = body.useResume !== false;
    const requestedCount = typeof body.count === "number" ? body.count : Number(body.count);
    const count = [3, 5, 8].includes(requestedCount) ? requestedCount : 3;

    const session = await createInterviewSession({
      userId: dbUser.id,
      interviewType,
      topic,
      difficulty,
    });

    if (!useResume) {
      return NextResponse.json({
        sessionId: session.id,
        questions: [],
        groundedIn: null,
        source: "standard",
      });
    }

    try {
      const prep = await generatePersonalizedQuestions({
        dbUserId: dbUser.id,
        targetRole: topic || undefined,
        difficulty,
        count,
      });

      return NextResponse.json({
        sessionId: session.id,
        questions: prep.questions.map((item) => ({
          question: item.question,
          focus: item.focus,
          basis: item.basis,
        })),
        groundedIn: prep.groundedIn,
        source: prep.source,
      });
    } catch (error: unknown) {
      console.warn(
        "LIVE ROOM PERSONALIZATION FALLBACK:",
        error instanceof Error ? error.message : error
      );
      return NextResponse.json({
        sessionId: session.id,
        questions: [],
        groundedIn: null,
        source: "standard",
      });
    }
  } catch (error: unknown) {
    console.error("LIVE ROOM ERROR:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: "Failed to start the live interview room." },
      { status: 500 }
    );
  }
}
