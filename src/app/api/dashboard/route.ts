
import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import { getDashboardResumeAtsScore } from "@/lib/dashboard-metrics.mjs";
import {
  rateLimit,
  rateLimitUnavailableResponse,
  tooManyRequestsResponse,
  configuredRateLimit,
} from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

type DashboardDbUser = {
  id: string;
};

type CompletedInterview = {
  id: string;
  interviewType: string;
  topic: string | null;
  difficulty: string | null;
  totalScore: number | null;
  averageScore: number | null;
  startedAt: Date;
  completedAt: Date | null;
};

type InterviewAnswerWeakness = {
  weaknesses: string[];
};

type ResumeAnalysisSummary = {
  id: string;
  targetRole: string;
  score: number;
  atsScore: number;
  skillsMatch: number;
  keywordMatch: number;
  createdAt: Date;
};

type WeakArea = {
  name: string;
  count: number;
  percent: number;
};

type RecentActivity = {
  title: string;
  subtitle: string;
  score: string;
  date: string;
  type: "INTERVIEW" | "RESUME_ANALYSIS";
};

type RecentActivityWithTimestamp = RecentActivity & {
  sortTimestamp: number;
};

type InterviewResult = {
  id: string;
  interviewType: string;
  topic: string | null;
  difficulty: string | null;
  score: number;
  totalScore: number;
  averageScore: number;
  createdAt: Date;
};

type ResumeResult = {
  id: string;
  targetRole: string;
  score: number;
  atsScore: number;
  skillsMatch: number;
  keywordMatch: number;
  createdAt: Date;
};

const fallbackDashboard = {
  totalInterviews: 0,
  averageScore: 0,
  dsaSolved: 0,
  resumeAtsScore: 0,
  weakAreas: [] as WeakArea[],
  recentActivity: [] as RecentActivity[],
  resumeResults: [] as ResumeResult[],
  interviewResults: [] as InterviewResult[],
};

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(
        () => reject(new Error("Dashboard request timeout")),
        ms
      )
    ),
  ]);
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return "Unknown error occurred.";
}

function formatDate(date?: Date | null): string {
  if (!date) return "Recently";

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

// Dashboard-specific user lookup.
// Existing users do not need a Clerk profile API request.
async function getDashboardDbUser(): Promise<DashboardDbUser | null> {
  const { userId } = await auth();

  if (!userId) {
    return null;
  }

  // Fast path: existing database user
  const existingUser = await prisma.user.findUnique({
    where: {
      clerkId: userId,
    },
    select: {
      id: true,
    },
  });

  if (existingUser) {
    return existingUser;
  }

  // Slow path: only for users missing from the database
  let clerkUser = null;

  try {
    clerkUser = await currentUser();
  } catch (error) {
    console.error("CLERK CURRENT USER ERROR:", error);
  }

  const email =
    clerkUser?.emailAddresses?.[0]?.emailAddress ?? null;

  const name =
    clerkUser?.fullName ?? clerkUser?.username ?? null;

  // Upsert handles concurrent first-time requests safely.
  return prisma.user.upsert({
    where: {
      clerkId: userId,
    },
    update: {},
    create: {
      clerkId: userId,
      name,
      email,
    },
    select: {
      id: true,
    },
  });
}

function buildWeakAreas(
  answers: InterviewAnswerWeakness[]
): WeakArea[] {
  const weaknessMap = new Map<string, number>();

  for (const answer of answers) {
    for (const weakness of answer.weaknesses || []) {
      const cleanWeakness = weakness.trim();

      if (!cleanWeakness) continue;

      weaknessMap.set(
        cleanWeakness,
        (weaknessMap.get(cleanWeakness) || 0) + 1
      );
    }
  }

  const totalWeaknessCount = Array.from(
    weaknessMap.values()
  ).reduce((sum, count) => sum + count, 0);

  if (totalWeaknessCount === 0) {
    return [];
  }

  return Array.from(weaknessMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => ({
      name,
      count,
      percent: Math.round(
        (count / totalWeaknessCount) * 100
      ),
    }));
}

async function getPostgresDashboard(dbUser: DashboardDbUser) {
  // Fetch dashboard data concurrently.
  const [
    completedInterviewsData,
    allInterviewAnswersData,
    resumeAnalysesData,
  ] = await Promise.all([
    prisma.interviewSession.findMany({
      where: {
        userId: dbUser.id,
        completedAt: {
          not: null,
        },
      },
      orderBy: {
        completedAt: "desc",
      },
      take: 20,
      select: {
        id: true,
        interviewType: true,
        topic: true,
        difficulty: true,
        totalScore: true,
        averageScore: true,
        startedAt: true,
        completedAt: true,
      },
    }),

    prisma.interviewAnswer.findMany({
      where: {
        session: {
          userId: dbUser.id,
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 100,
      select: {
        weaknesses: true,
      },
    }),

    prisma.resumeAnalysis.findMany({
      where: {
        userId: dbUser.id,
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 10,
      select: {
        id: true,
        targetRole: true,
        score: true,
        atsScore: true,
        skillsMatch: true,
        keywordMatch: true,
        createdAt: true,
      },
    }),
  ]);

  const completedInterviews =
    completedInterviewsData as CompletedInterview[];

  const allInterviewAnswers =
    allInterviewAnswersData as InterviewAnswerWeakness[];

  const resumeAnalyses =
    resumeAnalysesData as ResumeAnalysisSummary[];

  const totalInterviews = completedInterviews.length;

  const scoredInterviews = completedInterviews.filter(
    (session) => session.averageScore !== null
  );

  const averageScore =
    scoredInterviews.length > 0
      ? Number(
        (
          scoredInterviews.reduce(
            (sum, session) =>
              sum + Number(session.averageScore || 0),
            0
          ) / scoredInterviews.length
        ).toFixed(1)
      )
      : 0;

  const dsaSolved = completedInterviews.filter(
    (session) => session.interviewType === "DSA"
  ).length;

  const resumeAtsScore =
    getDashboardResumeAtsScore(resumeAnalyses[0]);

  const interviewResults: InterviewResult[] =
    completedInterviews.map((session) => ({
      id: session.id,
      interviewType: session.interviewType,
      topic: session.topic,
      difficulty: session.difficulty,
      score: session.averageScore || 0,
      totalScore: session.totalScore || 0,
      averageScore: session.averageScore || 0,
      createdAt: session.completedAt || session.startedAt,
    }));

  const resumeResults: ResumeResult[] =
    resumeAnalyses.map((analysis) => ({
      id: analysis.id,
      targetRole: analysis.targetRole,
      score: analysis.score,
      atsScore: analysis.atsScore,
      skillsMatch: analysis.skillsMatch,
      keywordMatch: analysis.keywordMatch,
      createdAt: analysis.createdAt,
    }));

  const interviewActivities: RecentActivityWithTimestamp[] =
    completedInterviews.slice(0, 5).map((session) => {
      const activityDate =
        session.completedAt || session.startedAt;

      return {
        title: `${session.interviewType} Interview`,
        subtitle: `${session.topic || "General"} • ${session.difficulty || "Easy"
          }`,
        score: `${session.averageScore || 0}/10`,
        date: formatDate(activityDate),
        type: "INTERVIEW",
        sortTimestamp: activityDate.getTime(),
      };
    });

  const resumeActivities: RecentActivityWithTimestamp[] =
    resumeAnalyses.slice(0, 5).map((analysis) => ({
      title: "Resume Analysis",
      subtitle: analysis.targetRole,
      score: `${Math.round(analysis.atsScore || 0)}% ATS`,
      date: formatDate(analysis.createdAt),
      type: "RESUME_ANALYSIS",
      sortTimestamp: analysis.createdAt.getTime(),
    }));

  const recentActivity: RecentActivity[] = [
    ...interviewActivities,
    ...resumeActivities,
  ]
    .sort(
      (a, b) => b.sortTimestamp - a.sortTimestamp
    )
    .slice(0, 8)
    .map((activity) => {
      const result = { ...activity };
      delete (result as Partial<typeof result>).sortTimestamp;
      return result;
    });
  return {
    totalInterviews,
    averageScore,
    dsaSolved,
    resumeAtsScore,
    weakAreas: buildWeakAreas(allInterviewAnswers),
    recentActivity,
    resumeResults,
    interviewResults,
  };
}

export async function GET() {
  try {
    const dbUser = await getDashboardDbUser();

    if (!dbUser) {
      return NextResponse.json(
        {
          ...fallbackDashboard,
          error: "Unauthorized. Please login first.",
        },
        { status: 401 }
      );
    }

    const limitResult = await rateLimit({
      key: `${dbUser.id}:dashboard`,
      prefix: "read-api",
      limit: configuredRateLimit(
        "RATE_LIMIT_DASHBOARD_PER_MINUTE",
        60
      ),
      windowSeconds: 60,
    });

    if (limitResult.status === "unavailable") {
      return rateLimitUnavailableResponse(
        limitResult,
        fallbackDashboard
      );
    }

    if (!limitResult.success) {
      return tooManyRequestsResponse(
        limitResult,
        fallbackDashboard
      );
    }

    const dashboard = await withTimeout(
      getPostgresDashboard(dbUser),
      15000
    );

    return NextResponse.json(dashboard, {
      status: 200,
    });
  } catch (error: unknown) {
    console.error(
      "DASHBOARD API ERROR:",
      getErrorMessage(error)
    );

    return NextResponse.json(
      {
        ...fallbackDashboard,
        error: getErrorMessage(error),
      },
      { status: 200 }
    );
  }
}
