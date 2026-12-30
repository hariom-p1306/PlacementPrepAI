import { NextResponse } from "next/server";
import { getCurrentDbUser } from "@/lib/user";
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

export async function DELETE() {
  try {
    const dbUser = await getCurrentDbUser();

    if (!dbUser) {
      return NextResponse.json(
        {
          success: false,
          deletedCount: 0,
          error: "Unauthorized. Please login first.",
        },
        { status: 401 }
      );
    }

    const limitResult = await rateLimit({
      key: `${dbUser.id}:interview-cleanup`,
      prefix: "write-api",
      limit: configuredRateLimit("RATE_LIMIT_INTERVIEW_CLEANUP_PER_MINUTE", 10),
      windowSeconds: 60,
    });
    if (limitResult.status === "unavailable") {
      return rateLimitUnavailableResponse(limitResult, {
        success: false,
        deletedCount: 0,
      });
    }
    if (!limitResult.success) {
      return tooManyRequestsResponse(limitResult, {
        success: false,
        deletedCount: 0,
      });
    }

    const result = await prisma.interviewSession.deleteMany({
      where: {
        userId: dbUser.id,
        completedAt: null,
        answers: {
          none: {},
        },
      },
    });

    return NextResponse.json(
      {
        success: true,
        deletedCount: result.count,
        message: `${result.count} incomplete interview session(s) cleaned.`,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    console.error("INTERVIEW CLEANUP ERROR:", getErrorMessage(error));

    return NextResponse.json(
      {
        success: false,
        deletedCount: 0,
        error: getErrorMessage(error),
      },
      { status: 200 }
    );
  }
}
