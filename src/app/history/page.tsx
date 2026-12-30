"use client";

import { useCallback, useEffect, useState } from "react";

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
      <div className="text-center text-gray-400 py-8 text-sm">
        Run a JD match to start tracking your score trend.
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
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [role, setRole] = useState("");
  const [difficulty, setDifficulty] = useState("Medium");
  const [generating, setGenerating] = useState(false);
  const [prep, setPrep] = useState<PersonalizedPrep | null>(null);
  const [prepError, setPrepError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/history");
        const data = await res.json();
        setReports(data.reports || []);
        setTrend(data.trend || []);
        setStats(data.stats || null);
        if (data.reports?.[0]?.targetRole) setRole(data.reports[0].targetRole);
      } catch (error) {
        console.error("Failed to fetch JD history:", error);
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
  }, [role, difficulty]);

  if (loading) {
    return <div className="min-h-screen bg-gray-950 text-white p-6">Loading JD match history...</div>;
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white px-4 py-10">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <h1 className="text-3xl md:text-4xl font-bold">JD Match History & Personalized Prep</h1>
            <p className="text-gray-400 mt-2">
              Track score trends from your saved pgvector RAG reports and generate interview questions grounded in your own resume/JD gaps.
            </p>
          </div>
          <a
            href="/resume"
            className="bg-blue-600 hover:bg-blue-700 px-5 py-3 rounded-xl font-semibold text-center"
          >
            New JD Match
          </a>
        </div>

        {/* KPI cards */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {[
            { label: "Reports", value: String(stats?.totalReports ?? 0), color: "text-white" },
            { label: "Best Match", value: `${stats?.bestScore ?? 0}%`, color: scoreColor(stats?.bestScore ?? 0) },
            { label: "Latest Match", value: `${stats?.latestScore ?? 0}%`, color: scoreColor(stats?.latestScore ?? 0) },
            { label: "Average", value: `${stats?.averageScore ?? 0}%`, color: scoreColor(stats?.averageScore ?? 0) },
            { label: "Vector Chunks", value: String(stats?.chunksStored ?? 0), color: "text-purple-400" },
          ].map((card) => (
            <div key={card.label} className="bg-gray-900 border border-gray-800 rounded-xl p-4 text-center">
              <p className="text-xs text-gray-500">{card.label}</p>
              <p className={`text-2xl font-bold mt-1 ${card.color}`}>{card.value}</p>
            </div>
          ))}
        </div>

        {/* Retrieval metadata strip */}
        {(stats?.retrievalMethod || stats?.embeddingProvider) && (
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="px-3 py-1 rounded-full bg-blue-600/20 border border-blue-500 text-blue-300">
              Retrieval: {stats.retrievalMethod}
            </span>
            <span className="px-3 py-1 rounded-full bg-purple-600/20 border border-purple-500 text-purple-300">
              Embeddings: {stats.embeddingProvider || "unknown"}
            </span>
            <span className="px-3 py-1 rounded-full bg-gray-800 border border-gray-700 text-gray-300">
              Resume chunks: {stats?.chunkStats?.resume ?? 0} · JD chunks: {stats?.chunkStats?.jd ?? 0}
            </span>
          </div>
        )}

        {/* Score trend */}
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold">JD Match Score Trend</h2>
            {stats && stats.totalReports > 1 && (
              <span className={`text-sm font-semibold ${stats.delta >= 0 ? "text-green-400" : "text-red-400"}`}>
                {stats.delta >= 0 ? "+" : ""}{stats.delta} vs previous
              </span>
            )}
          </div>
          <TrendChart points={trend} />
        </div>

        {/* Personalized interview questions */}
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
          <h2 className="text-lg font-bold mb-1">Personalized Interview Questions (RAG-Grounded)</h2>
          <p className="text-sm text-gray-400 mb-4">
            Uses your saved JD report gaps + pgvector resume/JD chunks via hybrid retrieval, then generates role-specific questions with Groq (or deterministic fallback).
          </p>

          <div className="flex flex-col md:flex-row gap-3 mb-4">
            <input
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Target role (defaults to latest JD match)"
              className="flex-1 bg-gray-950 border border-gray-700 rounded-xl px-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
            />
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="bg-gray-950 border border-gray-700 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-blue-500"
            >
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
            <button
              onClick={generateQuestions}
              disabled={generating}
              className="bg-purple-600 hover:bg-purple-700 disabled:bg-purple-800 px-5 py-3 rounded-xl font-semibold cursor-pointer"
            >
              {generating ? "Generating..." : "Generate Questions"}
            </button>
          </div>

          {prepError && <p className="text-red-400 text-sm mb-3">{prepError}</p>}

          {prep && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="px-3 py-1 rounded-full bg-blue-600/20 border border-blue-500 text-blue-300">
                  Source: {prep.source}
                </span>
                <span className="px-3 py-1 rounded-full bg-purple-600/20 border border-purple-500 text-purple-300">
                  {prep.groundedIn.retrievalMethod}
                </span>
                <span className="px-3 py-1 rounded-full bg-gray-800 border border-gray-700 text-gray-300">
                  {prep.groundedIn.chunksUsed} chunks · embeddings: {prep.groundedIn.embeddingProvider || "n/a"}
                </span>
              </div>
              {prep.warning && <p className="text-yellow-400 text-xs">{prep.warning}</p>}
              {prep.questions.map((q, i) => (
                <div key={`${q.question}-${i}`} className="bg-gray-950 border border-gray-800 rounded-xl p-4">
                  <div className="flex flex-wrap gap-2 mb-2 text-xs">
                    <span className="px-2 py-0.5 rounded-full bg-purple-600/20 text-purple-300">Q{i + 1}</span>
                    <span className="px-2 py-0.5 rounded-full bg-blue-600/20 text-blue-300">{q.focus}</span>
                    <span className="px-2 py-0.5 rounded-full bg-gray-800 text-gray-400">{q.basis}</span>
                  </div>
                  <p className="text-sm text-gray-200 leading-6">{q.question}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Report timeline */}
        <div>
          <h2 className="text-xl font-bold mb-4">Saved JD Match Reports ({reports.length})</h2>
          {reports.length === 0 ? (
            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-8 text-center">
              <p className="text-gray-400 mb-4">No JD match reports yet. Run a match on /resume to populate history.</p>
              <a href="/resume" className="inline-block bg-blue-600 hover:bg-blue-700 px-5 py-3 rounded-xl font-semibold">
                Go to Resume Matcher
              </a>
            </div>
          ) : (
            <div className="space-y-4">
              {reports.map((report) => {
                const isExpanded = expandedId === report.id;
                return (
                  <div key={report.id} className="bg-gray-900 border border-gray-800 rounded-2xl p-5">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap gap-2 mb-3 text-xs">
                          <span className="px-3 py-1 rounded-full bg-blue-600/20 border border-blue-500 text-blue-300">
                            {report.targetRole}
                          </span>
                          <span className="px-3 py-1 rounded-full bg-gray-800 border border-gray-700 text-gray-300">
                            {report.source === "ai" ? "AI" : "Fallback"}
                          </span>
                          <span className="px-3 py-1 rounded-full bg-purple-600/20 border border-purple-500 text-purple-300">
                            {report.retrievalMethod || "lexical"}
                          </span>
                          {report.embeddingProvider && (
                            <span className="px-3 py-1 rounded-full bg-green-600/20 border border-green-500 text-green-300">
                              embeddings: {report.embeddingProvider}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-gray-400">{formatDate(report.createdAt)}</p>
                        <p className="text-sm text-gray-300 mt-2 max-w-2xl">{report.summary}</p>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {[
                          { label: "Match", value: report.matchScore },
                          { label: "ATS", value: report.atsScore },
                          { label: "Skills", value: report.skillsMatch },
                          { label: "Keywords", value: report.keywordMatch },
                        ].map((m) => (
                          <div key={m.label} className="bg-gray-950 border border-gray-800 rounded-xl px-4 py-3 text-center">
                            <p className="text-xs text-gray-500">{m.label}</p>
                            <p className={`text-xl font-bold ${scoreColor(m.value)}`}>{Math.round(m.value)}%</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-5">
                      {[
                        { label: "Match", value: report.matchScore },
                        { label: "ATS", value: report.atsScore },
                        { label: "Skills", value: report.skillsMatch },
                        { label: "Keywords", value: report.keywordMatch },
                      ].map((m) => (
                        <div key={m.label}>
                          <div className="flex justify-between text-xs text-gray-400 mb-1">
                            <span>{m.label}</span><span>{Math.round(m.value)}%</span>
                          </div>
                          <div className="h-2 bg-gray-800 rounded-full overflow-hidden">
                            <div className={`h-full ${barColor(m.value)}`} style={{ width: `${Math.min(100, m.value)}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>

                    <button
                      onClick={() => setExpandedId(isExpanded ? null : report.id)}
                      className="mt-5 bg-blue-600 hover:bg-blue-700 px-5 py-2.5 rounded-xl font-semibold cursor-pointer"
                    >
                      {isExpanded ? "Hide Details" : "View Details"}
                    </button>

                    {isExpanded && (
                      <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="bg-gray-950 border border-gray-800 rounded-xl p-4">
                          <h3 className="text-green-400 font-bold mb-2 text-sm">Matched Keywords</h3>
                          <div className="flex flex-wrap gap-2">
                            {(report.matchedKeywords || []).map((k) => (
                              <span key={k} className="px-2 py-0.5 rounded-full bg-green-600/20 text-green-300 text-xs">{k}</span>
                            ))}
                          </div>
                        </div>
                        <div className="bg-gray-950 border border-gray-800 rounded-xl p-4">
                          <h3 className="text-red-400 font-bold mb-2 text-sm">Missing Keywords</h3>
                          <div className="flex flex-wrap gap-2">
                            {(report.missingKeywords || []).map((k) => (
                              <span key={k} className="px-2 py-0.5 rounded-full bg-red-600/20 text-red-300 text-xs">{k}</span>
                            ))}
                          </div>
                        </div>
                        <div className="bg-gray-950 border border-gray-800 rounded-xl p-4">
                          <h3 className="text-blue-400 font-bold mb-2 text-sm">Strengths</h3>
                          <ul className="list-disc list-inside text-gray-300 text-sm space-y-1">
                            {(report.strengths || []).map((s) => <li key={s}>{s}</li>)}
                          </ul>
                        </div>
                        <div className="bg-gray-950 border border-gray-800 rounded-xl p-4">
                          <h3 className="text-yellow-400 font-bold mb-2 text-sm">Gaps</h3>
                          <ul className="list-disc list-inside text-gray-300 text-sm space-y-1">
                            {(report.gaps || []).map((g) => <li key={g}>{g}</li>)}
                          </ul>
                        </div>
                        <div className="bg-gray-950 border border-gray-800 rounded-xl p-4">
                          <h3 className="text-purple-400 font-bold mb-2 text-sm">Suggested Resume Bullets</h3>
                          <ul className="list-disc list-inside text-gray-300 text-sm space-y-1">
                            {(report.suggestedBullets || []).map((b) => <li key={b}>{b}</li>)}
                          </ul>
                        </div>
                        <div className="bg-gray-950 border border-gray-800 rounded-xl p-4">
                          <h3 className="text-cyan-400 font-bold mb-2 text-sm">Saved Interview Questions</h3>
                          <ul className="list-decimal list-inside text-gray-300 text-sm space-y-1">
                            {(report.interviewQuestions || []).map((q) => <li key={q}>{q}</li>)}
                          </ul>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
