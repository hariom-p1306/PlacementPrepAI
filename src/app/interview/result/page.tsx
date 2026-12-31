"use client";

import { useRouter } from "next/navigation";
import { questions } from "@/data/questions";
import { useInterviewStore } from "@/features/interview/interview.store";

export default function ResultPage() {
  const { scores, answers, feedbacks, reset } = useInterviewStore();
  const hasHydrated = useInterviewStore((state) => state._hasHydrated);
  const router = useRouter();

  if (!hasHydrated) {
    return (
      <main className="min-h-screen px-4 py-8 sm:px-6 md:px-8 md:py-10">
        <div className="mx-auto max-w-4xl rounded-2xl border border-gray-800 bg-gray-900/70 p-8">
          <div className="h-6 w-52 animate-pulse rounded bg-gray-800" />
          <div className="mt-4 h-4 w-80 max-w-full animate-pulse rounded bg-gray-800" />
        </div>
      </main>
    );
  }

  if (answers.length === 0) {
    return (
      <main className="min-h-screen px-4 py-8 sm:px-6 md:px-8 md:py-10">
        <div className="mx-auto max-w-4xl rounded-2xl border border-gray-800 bg-gray-900/80 p-8 text-center">
          <h1 className="text-2xl font-bold text-white">No interview data found</h1>
          <p className="mt-2 text-sm text-gray-400">Complete an interview session to see your summary here.</p>
          <button type="button" onClick={() => router.push("/interview/start")} className="mt-5 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 cursor-pointer">
            Start interview
          </button>
        </div>
      </main>
    );
  }

  const totalScore = scores.reduce((a, b) => a + b, 0);
  const avgScore = scores.length ? totalScore / scores.length : 0;
  const percentage = scores.length ? Math.round((totalScore / (scores.length * 10)) * 100) : 0;

  return (
    <main className="min-h-screen px-4 py-8 sm:px-6 md:px-8 md:py-10">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">Interview complete</div>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Interview Summary</h1>
          <p className="mt-2 text-sm text-gray-400">Review your answers, scores, and improvement feedback.</p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-gray-800 bg-gray-900/80 p-6 text-center shadow-xl shadow-black/10">
            <p className="text-xs font-medium text-gray-500">Total score</p>
            <p className="mt-2 text-4xl font-bold text-white">{totalScore}</p>
          </div>
          <div className="rounded-2xl border border-gray-800 bg-gray-900/80 p-6 text-center shadow-xl shadow-black/10">
            <p className="text-xs font-medium text-gray-500">Average score</p>
            <p className="mt-2 text-4xl font-bold text-blue-400">{avgScore.toFixed(1)}<span className="text-lg text-gray-500">/10</span></p>
          </div>
          <div className="rounded-2xl border border-gray-800 bg-gray-900/80 p-6 text-center shadow-xl shadow-black/10">
            <p className="text-xs font-medium text-gray-500">Percentage</p>
            <p className="mt-2 text-4xl font-bold text-green-400">{percentage}%</p>
          </div>
        </div>

        <div className="space-y-4">
          {answers.map((ans, i) => {
            const fb = feedbacks[i];
            return (
              <article key={i} className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 sm:p-6 shadow-xl shadow-black/10">
                <div className="mb-4 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-gray-500">Question {i + 1}</p>
                    <h2 className="mt-1 text-base font-semibold text-white leading-6">{questions[i]?.question || "Question not found"}</h2>
                  </div>
                  {fb && (
                    <span className="shrink-0 rounded-xl border border-blue-500/30 bg-blue-500/10 px-3 py-1.5 text-sm font-semibold text-blue-300">
                      {fb.score}/10
                    </span>
                  )}
                </div>

                <div className="rounded-xl border border-gray-800 bg-gray-950/50 p-4">
                  <p className="mb-2 text-xs font-medium text-gray-500">Your answer</p>
                  <p className="whitespace-pre-wrap text-sm leading-6 text-gray-300">{ans}</p>
                </div>

                {fb && (
                  <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div className="rounded-xl border border-gray-800 bg-gray-950/50 p-4">
                      <p className="mb-2 text-sm font-medium text-red-400">Weaknesses</p>
                      <p className="text-sm leading-6 text-gray-300">{fb.weaknesses.join(", ") || "None noted."}</p>
                    </div>
                    <div className="rounded-xl border border-gray-800 bg-gray-950/50 p-4">
                      <p className="mb-2 text-sm font-medium text-green-400">Strengths</p>
                      <p className="text-sm leading-6 text-gray-300">{(fb.strengths || []).join(", ") || "None noted."}</p>
                    </div>
                    {(fb.improvement_tips || []).length > 0 && (
                      <div className="md:col-span-2 rounded-xl border border-gray-800 bg-gray-950/50 p-4">
                        <p className="mb-2 text-sm font-medium text-blue-400">Improvement tips</p>
                        <p className="text-sm leading-6 text-gray-300">{fb.improvement_tips.join(", ")}</p>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button type="button" onClick={() => { reset(); router.push("/interview/start"); }} className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 cursor-pointer">
            Restart interview
          </button>
          <button type="button" onClick={() => router.push("/roadmap")} className="rounded-xl border border-purple-500/40 bg-purple-500/15 px-6 py-3 text-sm font-semibold text-purple-200 transition hover:bg-purple-500/25 cursor-pointer">
            Fix weak areas in AI Roadmap
          </button>
          <button type="button" onClick={() => router.push("/interview/dashboard")} className="rounded-xl border border-gray-700 bg-gray-900 px-6 py-3 text-sm font-semibold text-gray-200 transition hover:bg-gray-800 cursor-pointer">
            View dashboard
          </button>
        </div>
      </div>
    </main>
  );
}
