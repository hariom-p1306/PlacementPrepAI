"use client";

import { useEffect, useMemo, useState } from "react";

type WeakArea = {
  name: string;
  count?: number;
  percent: number;
};

type RecentActivity = {
  title: string;
  subtitle: string;
  score: string;
  date: string;
  type: "INTERVIEW" | "RESUME_ANALYSIS";
};

type ResumeLike = { createdAt?: string; atsScore?: number };
type InterviewLike = { createdAt?: string; score?: number };

type DashboardData = {
  totalInterviews: number;
  averageScore: number;
  dsaSolved: number;
  resumeAtsScore: number;
  weakAreas: WeakArea[];
  recentActivity: RecentActivity[];
  resumeResults?: ResumeLike[];
  interviewResults?: InterviewLike[];
};

const fallbackData: DashboardData = {
  totalInterviews: 0,
  averageScore: 0,
  dsaSolved: 0,
  resumeAtsScore: 0,
  weakAreas: [],
  recentActivity: [],
  resumeResults: [],
  interviewResults: [],
};

const defaultPerformanceData = [
  { date: "Day 1", score: 0 },
  { date: "Day 2", score: 0 },
  { date: "Day 3", score: 0 },
  { date: "Day 4", score: 0 },
  { date: "Day 5", score: 0 },
  { date: "Day 6", score: 0 },
  { date: "Day 7", score: 0 },
];

const nextSteps = [
  {
    title: "Practice weak DSA topics",
    desc: "Focus on topics that appear in your weak areas.",
  },
  {
    title: "Improve interview answers",
    desc: "Revisit questions where your score was low.",
  },
  {
    title: "Optimize resume keywords",
    desc: "Add role-specific skills to improve ATS match.",
  },
  {
    title: "Run a JD match",
    desc: "Use Resume Analyzer to get grounded gaps and questions.",
    href: "/resume",
  },
];

export default function DashboardPage() {
  const [dashboard, setDashboard] = useState<DashboardData>(fallbackData);
  const [loading, setLoading] = useState(true);

  const fetchDashboard = async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);

    try {
      setLoading(true);
      const res = await fetch("/api/dashboard", {
        cache: "no-store",
        signal: controller.signal,
      });
      const data = await res.json();

      if (!res.ok) {
        console.error("Dashboard API failed:", data);
        setDashboard(fallbackData);
        return;
      }

      setDashboard({ ...fallbackData, ...data });
    } catch (error: unknown) {
      if (error instanceof Error && error.name === "AbortError") {
        console.error("Dashboard request timed out");
      } else {
        console.error("Dashboard fetch error:", error);
      }
      setDashboard(fallbackData);
    } finally {
      clearTimeout(timeout);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  const stats = useMemo(
    () => [
      {
        title: "Total interviews",
        value: String(dashboard.totalInterviews || 0),
        change:
          dashboard.totalInterviews > 0
            ? "Tracked from your sessions"
            : "No interviews tracked yet",
        tone: "blue" as const,
      },
      {
        title: "Average score",
        value: `${dashboard.averageScore || 0}/10`,
        change:
          dashboard.averageScore > 0
            ? "Based on interview feedback"
            : "Complete an interview to update",
        tone: "green" as const,
      },
      {
        title: "DSA solved",
        value: String(dashboard.dsaSolved || 0),
        change:
          dashboard.dsaSolved > 0
            ? "DSA sessions completed"
            : "No DSA sessions tracked yet",
        tone: "purple" as const,
      },
      {
        title: "Resume ATS score",
        value: `${dashboard.resumeAtsScore || 0}%`,
        change:
          dashboard.resumeAtsScore > 0
            ? "Latest resume analysis"
            : "Analyze a resume to update",
        tone: "yellow" as const,
      },
    ],
    [dashboard]
  );

  const dynamicPerformanceData = useMemo(() => {
    const interviews = dashboard.interviewResults || [];
    if (!interviews.length) return defaultPerformanceData;
    const latest = interviews.slice(0, 7).reverse();
    return latest.map((item, index) => ({
      date: formatShortDate(item.createdAt) || `Attempt ${index + 1}`,
      score: Number(item.score || 0),
    }));
  }, [dashboard.interviewResults]);

  const streak = useMemo(() => {
    return calculateStreak([
      ...(dashboard.interviewResults || []),
      ...(dashboard.resumeResults || []),
    ]);
  }, [dashboard.interviewResults, dashboard.resumeResults]);

  const hasData = dashboard.totalInterviews > 0 || dashboard.resumeAtsScore > 0;

  return (
    <main className="min-h-screen px-4 py-8 sm:px-6 md:px-8 md:py-10">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">
              Your progress
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Dashboard</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-400 sm:text-base">
              Track interview practice, resume analysis, and what to focus on next.
            </p>
          </div>

          <button
            type="button"
            onClick={fetchDashboard}
            className="inline-flex items-center justify-center rounded-xl border border-gray-700 bg-gray-900 px-4 py-2.5 text-sm font-semibold text-gray-200 transition hover:bg-gray-800 disabled:opacity-60 cursor-pointer"
            disabled={loading}
          >
            {loading ? "Refreshing..." : "Refresh dashboard"}
          </button>
        </div>

        {!loading && !hasData && (
          <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 px-5 py-4 text-sm text-yellow-200">
            No progress data yet. Start an interview or analyze a resume to populate this dashboard.
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {stats.map((item) => (
            <StatCard key={item.title} item={item} />
          ))}
        </div>

        {/* Middle */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <section className="xl:col-span-2 rounded-2xl border border-gray-800 bg-gray-900/80 p-5 sm:p-6 shadow-xl shadow-black/20">
            <div className="mb-6 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-white">Performance overview</h2>
                <p className="text-sm text-gray-400">Recent interview scores.</p>
              </div>
              <span className="rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-xs text-gray-300">
                Interview score
              </span>
            </div>

            <div className="relative h-72 border-l border-b border-gray-700 pl-6 pb-6">
              <div className="pointer-events-none absolute inset-0">
                {[10, 8, 6, 4, 2, 0].map((num, index) => (
                  <div
                    key={num}
                    className="absolute left-0 right-0 border-t border-gray-800/80 text-xs text-gray-500"
                    style={{ top: `${index * 20}%` }}
                  >
                    <span className="absolute -left-6 -top-2">{num}</span>
                  </div>
                ))}
              </div>

              <div className="relative flex h-full items-end justify-between gap-2">
                {dynamicPerformanceData.map((item, index) => (
                  <div
                    key={`${item.date}-${index}`}
                    className="flex h-full flex-1 flex-col items-center justify-end"
                  >
                    <span className="mb-2 text-xs text-gray-300">{item.score}</span>
                    <div
                      className="w-full max-w-10 rounded-t-lg bg-blue-500/90 shadow-[0_0_18px_rgba(59,130,246,0.35)]"
                      style={{ height: `${Math.max(item.score * 10, 4)}%` }}
                    />
                    <span className="mt-3 hidden text-[11px] text-gray-500 sm:block">{item.date}</span>
                  </div>
                ))}
              </div>
            </div>

            <p className="mt-5 text-sm text-gray-400">
              {dashboard.totalInterviews > 0
                ? "Based on your saved interview evaluations."
                : "Complete interview sessions to generate the performance graph."}
            </p>
          </section>

          <section className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 sm:p-6 shadow-xl shadow-black/20">
            <h2 className="text-lg font-semibold text-white mb-1">Weak areas</h2>
            <p className="text-sm text-gray-400 mb-6">Topics to revisit based on your activity.</p>

            {dashboard.weakAreas.length > 0 ? (
              <div className="space-y-5">
                {dashboard.weakAreas.map((area) => (
                  <div key={area.name}>
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <span className="rounded-lg border border-gray-700 bg-gray-950 px-3 py-1.5 text-sm text-gray-200">
                        {area.name}
                      </span>
                      <span className="text-sm font-medium text-gray-300">{area.percent}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-gray-800">
                      <div
                        className="h-full rounded-full bg-red-400"
                        style={{ width: `${Math.min(100, area.percent)}%` }}
                      />
                    </div>
                    <p className="mt-1 text-xs text-gray-500">Found {area.count || 1} time(s)</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex min-h-[220px] items-center justify-center rounded-xl border border-dashed border-gray-800 bg-gray-950/40 px-6 text-center text-sm text-gray-500">
                No weak areas yet. Submit interviews or analyze a resume to generate insights.
              </div>
            )}
          </section>
        </div>

        {/* Bottom */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <section className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 sm:p-6">
            <h2 className="text-lg font-semibold text-white mb-4">Preparation streak</h2>
            <div className="flex items-end gap-2">
              <span className="text-5xl font-bold text-white">{streak}</span>
              <span className="mb-1 text-gray-400">day{streak === 1 ? "" : "s"}</span>
            </div>
            <p className="mt-3 text-sm leading-6 text-gray-400">
              {streak > 0
                ? "Nice work. Consistency is what makes interview prep stick."
                : "Start practicing today to build your streak."}
            </p>

            <div className="mt-6 flex justify-between gap-2">
              {getLastSixDays().map((day) => (
                <div key={day.label} className="flex flex-col items-center gap-2">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-full border text-xs font-semibold ${
                      day.active
                        ? "border-green-500/40 bg-green-500/15 text-green-400"
                        : "border-gray-700 bg-gray-800 text-gray-500"
                    }`}
                  >
                    {day.active ? "OK" : "-"}
                  </div>
                  <span className="text-[11px] text-gray-500">{day.label}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 sm:p-6">
            <h2 className="text-lg font-semibold text-white mb-5">Overall progress</h2>
            <div className="flex items-center gap-6">
              <div className="flex h-32 w-32 shrink-0 items-center justify-center rounded-full border-[10px] border-blue-500/80 bg-gray-950/40">
                <span className="text-2xl font-bold text-white">{getOverallProgress(dashboard)}%</span>
              </div>
              <div className="space-y-3 text-sm">
                <p className="text-gray-300"><span className="mr-2 text-blue-400">●</span>Interviews <span className="text-gray-500">{dashboard.totalInterviews}</span></p>
                <p className="text-gray-300"><span className="mr-2 text-yellow-400">●</span>Resume reports <span className="text-gray-500">{dashboard.resumeResults?.length || 0}</span></p>
                <p className="text-gray-300"><span className="mr-2 text-green-400">●</span>DSA solved <span className="text-gray-500">{dashboard.dsaSolved}</span></p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 sm:p-6">
            <h2 className="text-lg font-semibold text-white mb-1">Recommended next steps</h2>
            <p className="text-sm text-gray-400 mb-5">Small actions that move your prep forward.</p>
            <div className="space-y-3">
              {nextSteps.map((step) => {
                const inner = (
                  <div className="flex items-center gap-4 rounded-xl border border-gray-800 bg-gray-950/50 p-3 transition hover:border-blue-500/40 hover:bg-gray-950">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-300 text-sm font-semibold">
                      →
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold text-gray-100">{step.title}</h3>
                      <p className="mt-0.5 text-xs leading-5 text-gray-400">{step.desc}</p>
                    </div>
                  </div>
                );
                return step.href ? (
                  <a key={step.title} href={step.href} className="block">{inner}</a>
                ) : (
                  <div key={step.title}>{inner}</div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Recent activity */}
        <section className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-white">Recent activity</h2>
              <p className="text-sm text-gray-400">Your latest interview and resume actions.</p>
            </div>
            <a href="/interview/history" className="text-sm font-medium text-blue-400 hover:text-blue-300">
              View past interviews
            </a>
          </div>

          {dashboard.recentActivity.length > 0 ? (
            <div className="space-y-3">
              {dashboard.recentActivity.map((item, index) => (
                <div
                  key={`${item.title}-${index}`}
                  className="grid grid-cols-1 gap-3 rounded-xl border border-gray-800 bg-gray-950/50 p-4 md:grid-cols-[1fr_auto_auto] md:items-center"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-semibold ${
                      item.type === "RESUME_ANALYSIS"
                        ? "bg-yellow-500/10 text-yellow-300"
                        : "bg-blue-500/10 text-blue-300"
                    }`}>
                      {item.type === "RESUME_ANALYSIS" ? "CV" : "IV"}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-medium text-gray-100 truncate">{item.title}</h3>
                      <p className="text-sm text-gray-400 truncate">{item.subtitle}</p>
                    </div>
                  </div>
                  <p className="text-sm font-semibold text-green-400">{item.score}</p>
                  <p className="text-sm text-gray-500">{formatDate(item.date)}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex min-h-[140px] items-center justify-center rounded-xl border border-dashed border-gray-800 bg-gray-950/40 text-sm text-gray-500">
              No recent activity yet.
            </div>
          )}
        </section>

        <p className="text-sm text-gray-500">
          Tip: run a JD match from the Resume page to get personalized gaps and interview questions.
        </p>
      </div>
    </main>
  );
}

function StatCard({
  item,
}: {
  item: { title: string; value: string; change: string; tone: "blue" | "green" | "purple" | "yellow" };
}) {
  const toneMap = {
    blue: "border-blue-500/30 bg-blue-500/10 text-blue-300",
    green: "border-green-500/30 bg-green-500/10 text-green-300",
    purple: "border-purple-500/30 bg-purple-500/10 text-purple-300",
    yellow: "border-yellow-500/30 bg-yellow-500/10 text-yellow-300",
  };
  const dotMap = {
    blue: "bg-blue-400",
    green: "bg-green-400",
    purple: "bg-purple-400",
    yellow: "bg-yellow-400",
  };

  return (
    <div className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 shadow-xl shadow-black/10">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-gray-400">{item.title}</p>
          <h2 className="mt-2 text-3xl font-bold text-white">{item.value}</h2>
          <p className="mt-2 text-xs leading-5 text-gray-500">{item.change}</p>
        </div>
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${toneMap[item.tone]}`}>
          <span className={`h-2.5 w-2.5 rounded-full ${dotMap[item.tone]}`} />
        </div>
      </div>
    </div>
  );
}

function formatDate(date?: string) {
  if (!date) return "N/A";
  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatShortDate(date?: string) {
  if (!date) return "";
  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
  });
}

function getOverallProgress(data: DashboardData) {
  const interviewPart = Math.min(data.totalInterviews * 10, 40);
  const dsaPart = Math.min(data.dsaSolved * 5, 30);
  const resumePart = data.resumeAtsScore > 0 ? 30 : 0;
  return Math.min(interviewPart + dsaPart + resumePart, 100);
}

function calculateStreak(items: Array<{ createdAt?: string }>) {
  if (!items.length) return 0;
  const activeDates = new Set(
    items
      .map((item) => item.createdAt)
      .filter(Boolean)
      .map((date) => new Date(date as string).toDateString())
  );
  let streak = 0;
  const current = new Date();
  while (activeDates.has(current.toDateString())) {
    streak++;
    current.setDate(current.getDate() - 1);
  }
  return streak;
}

function getLastSixDays() {
  const days = [];
  for (let i = 5; i >= 0; i--) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    days.push({
      label: date.toLocaleDateString("en-IN", { weekday: "short" }),
      active: false,
    });
  }
  return days;
}
