"use client";

import { useEffect, useState } from "react";

type InterviewAnswer = {
  id: string;
  question: string;
  answer: string;
  score: number;
  strengths: string[];
  weaknesses: string[];
  improvementTips: string[];
  idealAnswer: string | null;
  createdAt: string;
};

type InterviewSession = {
  id: string;
  interviewType: string;
  topic: string | null;
  difficulty: string | null;
  totalScore: number | null;
  averageScore: number | null;
  startedAt: string;
  completedAt: string | null;
  answers: InterviewAnswer[];
};

export default function InterviewHistoryPage() {
  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [cleanupLoading, setCleanupLoading] = useState(false);
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(
    null
  );

  const fetchHistory = async () => {
    try {
      const res = await fetch("/api/interview/history");
      const data = await res.json();
      setSessions(data.sessions || []);
    } catch (error) {
      console.error("Failed to fetch interview history:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  const handleCleanupSessions = async () => {
    const confirmCleanup = window.confirm(
      "This will delete incomplete interview sessions where no answer was submitted. Completed interviews will not be deleted. Continue?"
    );

    if (!confirmCleanup) return;

    try {
      setCleanupLoading(true);
      const res = await fetch("/api/interview/cleanup", { method: "DELETE" });
      const data = await res.json();
      alert(data.message || "Cleanup completed.");
      await fetchHistory();
    } catch (error) {
      console.error("Cleanup failed:", error);
      alert("Failed to clean incomplete sessions.");
    } finally {
      setCleanupLoading(false);
    }
  };

  const formatDate = (date?: string | null) => {
    if (!date) return "Not completed";
    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(date));
  };

  const getScoreColor = (score: number | null) => {
    if (score === null) return "text-gray-400";
    if (score >= 8) return "text-green-400";
    if (score >= 5) return "text-yellow-400";
    return "text-red-400";
  };

  const totalCompleted = sessions.length;
  const averageScore =
    sessions.length > 0
      ? Number(
          (
            sessions.reduce(
              (sum, session) => sum + Number(session.averageScore || 0),
              0
            ) / sessions.length
          ).toFixed(1)
        )
      : 0;
  const bestScore =
    sessions.length > 0
      ? Math.max(...sessions.map((session) => Number(session.averageScore || 0)))
      : 0;

  if (loading) {
    return (
      <main className="min-h-screen px-4 py-8 sm:px-6 md:px-8 md:py-10">
        <div className="mx-auto max-w-6xl">
          <div className="rounded-2xl border border-gray-800 bg-gray-900/70 p-8">
            <div className="h-6 w-52 animate-pulse rounded bg-gray-800" />
            <div className="mt-3 h-4 w-80 max-w-full animate-pulse rounded bg-gray-800" />
            <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-24 animate-pulse rounded-xl bg-gray-800/70" />
              ))}
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen px-4 py-8 sm:px-6 md:px-8 md:py-10">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">
              Practice review
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Past Interviews
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-400 sm:text-base">
              Review your completed mock interviews, scores, answers, and AI feedback.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <a
              href="/interview/start"
              className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-500"
            >
              Start interview
            </a>
            <button
              type="button"
              onClick={handleCleanupSessions}
              disabled={cleanupLoading}
              className="inline-flex items-center justify-center rounded-xl border border-gray-700 bg-gray-900 px-5 py-3 text-sm font-semibold text-gray-200 transition hover:border-red-500/50 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
            >
              {cleanupLoading ? "Cleaning..." : "Clean incomplete sessions"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 shadow-xl shadow-black/10">
            <p className="text-xs font-medium text-gray-500">Completed interviews</p>
            <p className="mt-2 text-3xl font-bold text-white">{totalCompleted}</p>
            <p className="mt-1 text-[11px] text-gray-500">Sessions with submitted answers</p>
          </div>
          <div className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 shadow-xl shadow-black/10">
            <p className="text-xs font-medium text-gray-500">Average score</p>
            <p className={`mt-2 text-3xl font-bold ${getScoreColor(averageScore)}`}>{averageScore}/10</p>
            <p className="mt-1 text-[11px] text-gray-500">Across completed sessions</p>
          </div>
          <div className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 shadow-xl shadow-black/10">
            <p className="text-xs font-medium text-gray-500">Best score</p>
            <p className={`mt-2 text-3xl font-bold ${getScoreColor(bestScore)}`}>{bestScore}/10</p>
            <p className="mt-1 text-[11px] text-gray-500">Your highest session average</p>
          </div>
        </div>

        {sessions.length === 0 ? (
          <div className="rounded-2xl border border-gray-800 bg-gray-900/80 p-8 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-gray-800 text-gray-400">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
            </div>
            <h2 className="text-lg font-semibold text-white">No completed interviews yet</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-400">
              Complete an interview and submit your answer to see your history and feedback here.
            </p>
            <a
              href="/interview/start"
              className="mt-5 inline-flex rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-500"
            >
              Start interview
            </a>
          </div>
        ) : (
          <div className="space-y-4">
            {sessions.map((session) => {
              const isExpanded = expandedSessionId === session.id;
              const score = session.averageScore ?? 0;

              return (
                <article
                  key={session.id}
                  className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 shadow-xl shadow-black/10"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0">
                      <div className="mb-3 flex flex-wrap gap-2 text-xs">
                        <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-blue-300">
                          {session.interviewType}
                        </span>
                        <span className="rounded-full border border-purple-500/30 bg-purple-500/10 px-3 py-1 text-purple-300">
                          {session.topic || "General"}
                        </span>
                        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-emerald-300">
                          {session.difficulty || "Easy"}
                        </span>
                      </div>

                      <h2 className="text-xl font-semibold text-white">
                        {session.interviewType} mock interview
                      </h2>
                      <p className="mt-1 text-sm text-gray-400">
                        Completed on {formatDate(session.completedAt)}
                      </p>
                      <p className="mt-1 text-sm text-gray-500">
                        Questions attempted: {session.answers.length}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="rounded-xl border border-gray-800 bg-gray-950/60 px-5 py-3 text-center min-w-[120px]">
                        <p className="text-[11px] text-gray-500">Average score</p>
                        <p className={`mt-1 text-2xl font-bold ${getScoreColor(score)}`}>
                          {score}/10
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setExpandedSessionId(isExpanded ? null : session.id)}
                        className="inline-flex items-center justify-center rounded-xl border border-gray-700 bg-gray-800 px-4 py-3 text-sm font-medium text-gray-100 transition hover:bg-gray-700 cursor-pointer"
                      >
                        {isExpanded ? "Hide feedback" : "View feedback"}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-5 space-y-4 border-t border-gray-800 pt-5">
                      {session.answers.map((answer, index) => (
                        <div
                          key={answer.id}
                          className="rounded-xl border border-gray-800 bg-gray-950/50 p-5"
                        >
                          <div className="mb-4 flex items-start justify-between gap-4">
                            <div>
                              <p className="text-xs font-medium text-gray-500">Question {index + 1}</p>
                              <h3 className="mt-1 text-sm font-semibold text-gray-100 leading-6">
                                {answer.question}
                              </h3>
                            </div>
                            <span className={`shrink-0 rounded-lg bg-gray-900 px-3 py-1.5 text-sm font-semibold ${getScoreColor(answer.score)}`}>
                              {answer.score}/10
                            </span>
                          </div>

                          <div className="space-y-4 text-sm leading-6">
                            <div>
                              <p className="mb-1 font-medium text-gray-400">Your answer</p>
                              <p className="whitespace-pre-wrap text-gray-300">
                                {answer.answer || "No answer submitted."}
                              </p>
                            </div>

                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                              <div className="rounded-xl border border-gray-800 bg-gray-900/50 p-4">
                                <p className="mb-2 font-medium text-green-400">Strengths</p>
                                <ul className="space-y-1.5 text-gray-300">
                                  {(answer.strengths || []).length > 0 ? (
                                    answer.strengths.map((item) => (
                                      <li key={item} className="flex gap-2"><span className="text-green-400">-</span><span>{item}</span></li>
                                    ))
                                  ) : (
                                    <li className="text-gray-500">No strengths available.</li>
                                  )}
                                </ul>
                              </div>

                              <div className="rounded-xl border border-gray-800 bg-gray-900/50 p-4">
                                <p className="mb-2 font-medium text-red-400">Weaknesses</p>
                                <ul className="space-y-1.5 text-gray-300">
                                  {(answer.weaknesses || []).length > 0 ? (
                                    answer.weaknesses.map((item) => (
                                      <li key={item} className="flex gap-2"><span className="text-red-400">-</span><span>{item}</span></li>
                                    ))
                                  ) : (
                                    <li className="text-gray-500">No weaknesses available.</li>
                                  )}
                                </ul>
                              </div>
                            </div>

                            <div className="rounded-xl border border-gray-800 bg-gray-900/50 p-4">
                              <p className="mb-2 font-medium text-blue-400">Improvement tips</p>
                              <ul className="space-y-1.5 text-gray-300">
                                {(answer.improvementTips || []).length > 0 ? (
                                  answer.improvementTips.map((item) => (
                                    <li key={item} className="flex gap-2"><span className="text-blue-400">-</span><span>{item}</span></li>
                                  ))
                                ) : (
                                  <li className="text-gray-500">No tips available.</li>
                                )}
                              </ul>
                            </div>

                            <div className="rounded-xl border border-gray-800 bg-gray-900/50 p-4">
                              <p className="mb-2 font-medium text-yellow-400">Ideal answer</p>
                              <p className="whitespace-pre-wrap text-gray-300">
                                {answer.idealAnswer || "Ideal answer not available."}
                              </p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
