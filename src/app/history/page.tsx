"use client";

import { useCallback, useEffect, useState } from "react";
import { PageShell } from "@/components/ui/PageShell";

type JdReport = {
  id: string;
  targetRole: string;
  matchScore: number;
  atsScore: number;
  skillsMatch: number;
  keywordMatch: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  strengths: string[];
  gaps: string[];
  suggestedBullets: string[];
  interviewQuestions: string[];
  summary: string;
  source: string;
  retrievalMethod: string | null;
  embeddingProvider: string | null;
  createdAt: string;
};

type TrendPoint = {
  id: string;
  label: string;
  date: string;
  matchScore: number;
  atsScore: number;
};

type HistoryStats = {
  totalReports: number;
  bestScore: number;
  latestScore: number;
  averageScore: number;
  delta: number;
  chunksStored: number;
  chunkStats: Record<string, number>;
  embeddingProvider: string | null;
  retrievalMethod: string | null;
};

type PersonalizedQuestion = {
  question: string;
  focus: string;
  basis: string;
};

type PersonalizedPrep = {
  questions: PersonalizedQuestion[];
  source: string;
  groundedIn: {
    reportId: string | null;
    targetRole: string;
    chunksUsed: number;
    embeddingProvider: string | null;
    retrievalMethod: string;
  };
  warning?: string;
};

const formatDate = (date?: string | null) => {
  if (!date) return "Recently";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
};

const scoreColor = (score: number) =>
  score >= 75 ? "text-green-400" : score >= 50 ? "text-yellow-400" : "text-red-400";

const barColor = (score: number) =>
  score >= 75 ? "bg-green-500" : score >= 50 ? "bg-yellow-500" : "bg-red-500";

function TrendChart({ points }: { points: TrendPoint[] }) {
  if (!points.length) {
    return (
      <div className="rounded-xl border border-dashed border-gray-800 bg-gray-950/40 px-6 py-10 text-center">
        <p className="text-sm font-medium text-gray-300">No trend data yet</p>
        <p className="mt-1 text-sm text-gray-500">Run a JD match to start tracking your score over time.</p>
      </div>
    );
  }

  const width = 760;
  const height = 180;
  const padX = 34;
  const padY = 22;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  const coords = points.map((p, i) => {
    const x = points.length === 1
      ? padX + innerW / 2
      : padX + (i / (points.length - 1)) * innerW;
    const y = padY + innerH - (Math.min(100, Math.max(0, p.matchScore)) / 100) * innerH;
    return { x, y, p };
  });
  const line = coords.map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(" ");
  const area = `${line} L ${coords[coords.length - 1].x.toFixed(1)} ${padY + innerH} L ${coords[0].x.toFixed(1)} ${padY + innerH} Z`;

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[520px]" role="img" aria-label="JD match score trend">
        {[0, 25, 50, 75, 100].map((tick) => {
          const y = padY + innerH - (tick / 100) * innerH;
          return (
            <g key={tick}>
              <line x1={padX} x2={width - padX} y1={y} y2={y} stroke="#1f2937" strokeWidth="1" />
              <text x="6" y={y + 4} fill="#6b7280" fontSize="10">{tick}</text>
            </g>
          );
        })}
        {coords.length > 1 && <path d={area} fill="rgba(59,130,246,0.15)" />}
        {coords.length > 1 && <path d={line} fill="none" stroke="#60a5fa" strokeWidth="2.5" />}
        {coords.map((c) => (
          <g key={c.p.id}>
            <circle cx={c.x} cy={c.y} r="5" fill="#3b82f6" stroke="#fff" strokeWidth="1.5" />
            <text x={c.x} y={Math.max(12, c.y - 10)} textAnchor="middle" fill="#e5e7eb" fontSize="10">
              {c.p.matchScore}
            </text>
            <text x={c.x} y={height - 4} textAnchor="middle" fill="#9ca3af" fontSize="9">
              {new Date(c.p.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function HistoryPage() {
  const [reports, setReports] = useState<JdReport[]>([]);
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [stats, setStats] = useState<HistoryStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [role, setRole] = useState("");
  const [difficulty, setDifficulty] = useState("Medium");
  const [generating, setGenerating] = useState(false);
  const [prep, setPrep] = useState<PersonalizedPrep | null>(null);
  const [prepError, setPrepError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        setError(null);
        const res = await fetch("/api/history");
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Failed to load JD match history.");
          return;
        }
        setReports(data.reports || []);
        setTrend(data.trend || []);
        setStats(data.stats || null);
        if (data.reports?.[0]?.targetRole) setRole(data.reports[0].targetRole);
      } catch (err) {
        console.error("Failed to fetch JD history:", err);
        setError("Failed to load JD match history.");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const generateQuestions = useCallback(async () => {
    setGenerating(true);
    setPrepError(null);
    try {
      const res = await fetch("/api/interview/personalized", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetRole: role, difficulty, count: 5 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate questions.");
      setPrep(data as PersonalizedPrep);
    } catch (error: unknown) {
      setPrepError(error instanceof Error ? error.message : "Failed to generate questions.");
    } finally {
      setGenerating(false);
    }
  }, [role, difficulty]);  if (loading) {
    return (
      <PageShell maxWidth="6xl">
        <div className="rounded-2xl border border-gray-800 bg-gray-900/70 p-8">
          <div className="h-6 w-48 animate-pulse rounded bg-gray-800" />
          <div className="mt-3 h-4 w-80 max-w-full animate-pulse rounded bg-gray-800" />
          <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl bg-gray-800/70" />
            ))}
          </div>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell maxWidth="6xl">
      <div className="space-y-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">
              Saved reports and personalized prep
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              JD Matches
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-400 sm:text-base">
              Review your past resume-JD match reports, track score trends, and generate interview questions grounded in your gaps.
            </p>
          </div>
          <a
            href="/resume"
            className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-500"
          >
            New JD match
          </a>
        </div>

        {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</div>}

        {/* KPI cards */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {[
            { label: "Reports", value: String(stats?.totalReports ?? 0), color: "text-white", hint: "Saved matches" },
            { label: "Best score", value: `${stats?.bestScore ?? 0}%`, color: scoreColor(stats?.bestScore ?? 0), hint: "Highest match" },
            { label: "Latest score", value: `${stats?.latestScore ?? 0}%`, color: scoreColor(stats?.latestScore ?? 0), hint: "Most recent" },
            { label: "Average", value: `${stats?.averageScore ?? 0}%`, color: scoreColor(stats?.averageScore ?? 0), hint: "Across reports" },
            { label: "Stored chunks", value: String(stats?.chunksStored ?? 0), color: "text-purple-300", hint: "Resume + JD" },
          ].map((card) => (
            <div key={card.label} className="rounded-2xl border border-gray-800 bg-gray-900/80 p-4 shadow-xl shadow-black/10">
              <p className="text-xs font-medium text-gray-500">{card.label}</p>
              <p className={`mt-2 text-2xl font-bold ${card.color}`}>{card.value}</p>
              <p className="mt-1 text-[11px] text-gray-500">{card.hint}</p>
            </div>
          ))}
        </div>

        {/* Retrieval metadata */}
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1.5 text-blue-300">
            Retrieval: {stats?.retrievalMethod || "No reports yet"}
          </span>
          <span className="rounded-full border border-purple-500/30 bg-purple-500/10 px-3 py-1.5 text-purple-300">
            Embeddings: {stats?.embeddingProvider || "n/a"}
          </span>
          <span className="rounded-full border border-gray-700 bg-gray-900 px-3 py-1.5 text-gray-300">
            Resume chunks: {stats?.chunkStats?.resume ?? 0} | JD chunks: {stats?.chunkStats?.jd ?? 0}
          </span>
        </div>

        {/* Trend */}
        <section className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 sm:p-6 shadow-xl shadow-black/20">
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-white">Match score trend</h2>
              <p className="text-sm text-gray-400">How your JD match score changed over time.</p>
            </div>
            {stats && stats.totalReports > 1 && (
              <span className={`inline-flex w-fit rounded-full px-3 py-1 text-sm font-semibold ${stats.delta >= 0 ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400"}`}>
                {stats.delta >= 0 ? "+" : ""}{stats.delta} vs previous
              </span>
            )}
          </div>
          <TrendChart points={trend} />
        </section>

        {/* Personalized interview questions */}
        <section className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 sm:p-6 shadow-xl shadow-black/20">
          <div className="mb-5">
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-purple-500/30 bg-purple-500/10 px-3 py-1 text-xs font-medium text-purple-300">
              Personalized prep
            </div>
            <h2 className="text-lg font-semibold text-white">Interview questions based on your gaps</h2>
            <p className="mt-1 text-sm leading-6 text-gray-400">
              Generates questions using your latest JD match gaps and retrieved resume/JD chunks. If AI is unavailable, you still get deterministic gap-based questions.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_180px_auto]">
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-gray-300">Target role</span>
              <input
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. Backend Developer"
                className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white placeholder:text-gray-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-gray-300">Difficulty</span>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </label>
            <div className="flex items-end">
              <button
                type="button"
                onClick={generateQuestions}
                disabled={generating}
                className="inline-flex w-full items-center justify-center rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                {generating ? "Generating..." : "Generate questions"}
              </button>
            </div>
          </div>

          {prepError && (
            <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              {prepError}
            </div>
          )}

          {prep && (
            <div className="mt-5 space-y-4">
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1.5 text-blue-300">
                  Source: {prep.source}
                </span>
                <span className="rounded-full border border-purple-500/30 bg-purple-500/10 px-3 py-1.5 text-purple-300">
                  {prep.groundedIn.retrievalMethod}
                </span>
                <span className="rounded-full border border-gray-700 bg-gray-950 px-3 py-1.5 text-gray-300">
                  {prep.groundedIn.chunksUsed} chunks used
                </span>
                <span className="rounded-full border border-gray-700 bg-gray-950 px-3 py-1.5 text-gray-300">
                  Embeddings: {prep.groundedIn.embeddingProvider || "n/a"}
                </span>
              </div>
              {prep.warning && (
                <p className="rounded-xl border border-yellow-500/20 bg-yellow-500/5 px-4 py-3 text-xs text-yellow-300">
                  {prep.warning}
                </p>
              )}
              <div className="grid grid-cols-1 gap-3">
                {prep.questions.map((q, i) => (
                  <div key={`${q.question}-${i}`} className="rounded-xl border border-gray-800 bg-gray-950/60 p-4">
                    <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-md bg-purple-500/15 px-2 py-1 font-medium text-purple-300">Q{i + 1}</span>
                      <span className="rounded-md bg-blue-500/10 px-2 py-1 text-blue-300">{q.focus}</span>
                      <span className="rounded-md bg-gray-800 px-2 py-1 text-gray-400">{q.basis}</span>
                    </div>
                    <p className="text-sm leading-6 text-gray-200">{q.question}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Report timeline */}
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold text-white">Saved match reports</h2>
              <p className="mt-1 text-sm text-gray-400">{reports.length} report{reports.length === 1 ? "" : "s"} saved from Resume-JD matching.</p>
            </div>
          </div>

          {reports.length === 0 ? (
            <div className="rounded-2xl border border-gray-800 bg-gray-900/80 p-8 text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-gray-800 text-gray-400">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <path d="M14 2v6h6M16 13H8M16 17H8" />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-white">No JD match reports yet</h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-400">
                Run a resume-JD match first. Your results will appear here with trends and personalized question generation.
              </p>
              <a href="/resume" className="mt-5 inline-flex rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-500">
                Go to Resume Analyzer
              </a>
            </div>
          ) : (
            <div className="space-y-4">
              {reports.map((report) => {
                const isExpanded = expandedId === report.id;
                return (
                  <article key={report.id} className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 shadow-xl shadow-black/10">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0">
                        <div className="mb-3 flex flex-wrap gap-2 text-xs">
                          <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-blue-300">
                            {report.targetRole}
                          </span>
                          <span className="rounded-full border border-gray-700 bg-gray-800 px-3 py-1 text-gray-300">
                            {report.source === "ai" ? "AI result" : "Fallback result"}
                          </span>
                          <span className="rounded-full border border-purple-500/30 bg-purple-500/10 px-3 py-1 text-purple-300">
                            {report.retrievalMethod || "lexical"}
                          </span>
                          {report.embeddingProvider && (
                            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-emerald-300">
                              {report.embeddingProvider}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500">{formatDate(report.createdAt)}</p>
                        <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-300">{report.summary}</p>
                      </div>

                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:min-w-[360px]">
                        {[
                          { label: "Match", value: report.matchScore },
                          { label: "ATS", value: report.atsScore },
                          { label: "Skills", value: report.skillsMatch },
                          { label: "Keywords", value: report.keywordMatch },
                        ].map((m) => (
                          <div key={m.label} className="rounded-xl border border-gray-800 bg-gray-950/60 px-3 py-3 text-center">
                            <p className="text-[11px] text-gray-500">{m.label}</p>
                            <p className={`mt-1 text-xl font-bold ${scoreColor(m.value)}`}>{Math.round(m.value)}%</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-4">
                      {[
                        { label: "Match", value: report.matchScore },
                        { label: "ATS", value: report.atsScore },
                        { label: "Skills", value: report.skillsMatch },
                        { label: "Keywords", value: report.keywordMatch },
                      ].map((m) => (
                        <div key={m.label}>
                          <div className="mb-1 flex justify-between text-xs text-gray-400">
                            <span>{m.label}</span><span>{Math.round(m.value)}%</span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-gray-800">
                            <div className={`h-full rounded-full ${barColor(m.value)}`} style={{ width: `${Math.min(100, m.value)}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : report.id)}
                      className="mt-5 inline-flex items-center rounded-xl border border-gray-700 bg-gray-800 px-4 py-2.5 text-sm font-medium text-gray-100 transition hover:bg-gray-700 cursor-pointer"
                    >
                      {isExpanded ? "Hide details" : "View details"}
                    </button>

                    {isExpanded && (
                      <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div className="rounded-xl border border-gray-800 bg-gray-950/50 p-4">
                          <h3 className="mb-2 text-sm font-semibold text-green-400">Matched keywords</h3>
                          <div className="flex flex-wrap gap-2">
                            {(report.matchedKeywords || []).length > 0 ? report.matchedKeywords.map((k) => (
                              <span key={k} className="rounded-full bg-green-500/10 px-2.5 py-1 text-xs text-green-300">{k}</span>
                            )) : <p className="text-sm text-gray-500">No matched keywords saved.</p>}
                          </div>
                        </div>
                        <div className="rounded-xl border border-gray-800 bg-gray-950/50 p-4">
                          <h3 className="mb-2 text-sm font-semibold text-red-400">Missing keywords</h3>
                          <div className="flex flex-wrap gap-2">
                            {(report.missingKeywords || []).length > 0 ? report.missingKeywords.map((k) => (
                              <span key={k} className="rounded-full bg-red-500/10 px-2.5 py-1 text-xs text-red-300">{k}</span>
                            )) : <p className="text-sm text-gray-500">No missing keywords saved.</p>}
                          </div>
                        </div>
                        <div className="rounded-xl border border-gray-800 bg-gray-950/50 p-4">
                          <h3 className="mb-2 text-sm font-semibold text-blue-400">Strengths</h3>
                          <ul className="space-y-1.5 text-sm text-gray-300">
                            {(report.strengths || []).length > 0 ? report.strengths.map((s) => (
                              <li key={s} className="flex gap-2"><span className="text-blue-400">-</span><span>{s}</span></li>
                            )) : <li className="text-gray-500">No strengths saved.</li>}
                          </ul>
                        </div>
                        <div className="rounded-xl border border-gray-800 bg-gray-950/50 p-4">
                          <h3 className="mb-2 text-sm font-semibold text-yellow-400">Gaps</h3>
                          <ul className="space-y-1.5 text-sm text-gray-300">
                            {(report.gaps || []).length > 0 ? report.gaps.map((g) => (
                              <li key={g} className="flex gap-2"><span className="text-yellow-400">-</span><span>{g}</span></li>
                            )) : <li className="text-gray-500">No gaps saved.</li>}
                          </ul>
                        </div>
                        <div className="rounded-xl border border-gray-800 bg-gray-950/50 p-4">
                          <h3 className="mb-2 text-sm font-semibold text-purple-400">Suggested resume bullets</h3>
                          <ul className="space-y-1.5 text-sm text-gray-300">
                            {(report.suggestedBullets || []).length > 0 ? report.suggestedBullets.map((b) => (
                              <li key={b} className="flex gap-2"><span className="text-purple-400">-</span><span>{b}</span></li>
                            )) : <li className="text-gray-500">No bullets saved.</li>}
                          </ul>
                        </div>
                        <div className="rounded-xl border border-gray-800 bg-gray-950/50 p-4">
                          <h3 className="mb-2 text-sm font-semibold text-cyan-400">Saved interview questions</h3>
                          <ul className="space-y-1.5 text-sm text-gray-300">
                            {(report.interviewQuestions || []).length > 0 ? report.interviewQuestions.map((q) => (
                              <li key={q} className="flex gap-2"><span className="text-cyan-400">-</span><span>{q}</span></li>
                            )) : <li className="text-gray-500">No questions saved.</li>}
                          </ul>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </PageShell>
  );
}
