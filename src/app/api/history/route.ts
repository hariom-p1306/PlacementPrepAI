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

export async function GET() {
  try {
    const dbUser = await getCurrentDbUserId();
    if (!dbUser) {
      return NextResponse.json(
        { error: "Unauthorized. Please login first.", reports: [] },
        { status: 401 }
      );
    }

    const limitResult = await rateLimit({
      key: `${dbUser.id}:jd-history`,
      prefix: "read-api",
      limit: configuredRateLimit("RATE_LIMIT_JD_HISTORY_PER_MINUTE", 60),
      windowSeconds: 60,
    });
    if (limitResult.status === "unavailable") {
      return rateLimitUnavailableResponse(limitResult, { reports: [] });
    }
    if (!limitResult.success) {
      return tooManyRequestsResponse(limitResult, { reports: [] });
    }

    const [reports, chunkGroups] = await Promise.all([
      prisma.jdMatchReport.findMany({
        where: { userId: dbUser.id },
        orderBy: { createdAt: "desc" },
        take: 30,
        select: {
          id: true,
          targetRole: true,
          matchScore: true,
          atsScore: true,
          skillsMatch: true,
          keywordMatch: true,
          matchedKeywords: true,
          missingKeywords: true,
          strengths: true,
          gaps: true,
          suggestedBullets: true,
          interviewQuestions: true,
          summary: true,
          source: true,
          retrievalMethod: true,
          embeddingProvider: true,
          resumeSourceId: true,
          jdSourceId: true,
          createdAt: true,
        },
      }),
      prisma.documentChunk.groupBy({
        by: ["sourceType"],
        where: { userId: dbUser.id },
        _count: { _all: true },
      }),
    ]);

    const chunkStats: Record<string, number> = { resume: 0, jd: 0, note: 0 };
    for (const g of chunkGroups) {
      chunkStats[g.sourceType] = g._count._all;
    }

    const chronological = [...reports].reverse();
    const trend = chronological.map((r) => ({
      id: r.id,
      label: r.targetRole,
      date: r.createdAt,
      matchScore: Math.round(r.matchScore),
      atsScore: Math.round(r.atsScore),
    }));
    const scores = reports.map((r) => r.matchScore);
    const stats = {
      totalReports: reports.length,
      bestScore: scores.length ? Math.round(Math.max(...scores)) : 0,
      latestScore: scores.length ? Math.round(scores[0]) : 0,
      averageScore: scores.length
        ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
        : 0,
      delta: scores.length > 1 ? Math.round(scores[0] - scores[1]) : 0,
      chunksStored: Object.values(chunkStats).reduce((a, b) => a + b, 0),
      chunkStats,
      embeddingProvider: reports.find((r) => r.embeddingProvider)?.embeddingProvider ?? null,
      retrievalMethod: reports.find((r) => r.retrievalMethod)?.retrievalMethod ?? null,
    };

    return NextResponse.json({ reports, trend, stats }, { status: 200 });
  } catch (error: unknown) {
    console.error("JD HISTORY API ERROR:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: "Failed to load JD history.", reports: [], trend: [], stats: null },
      { status: 200 }
    );
  }
}
