"use client";

export type FeedbackItem = {
  score: number;
  strengths: string[];
  weaknesses: string[];
  improvement_tips: string[];
  ideal_answer: string;
};

export function FeedbackPanel({
  feedback,
  submittedAnswer,
  isLast,
  onNext,
}: {
  feedback: FeedbackItem;
  submittedAnswer: string;
  isLast: boolean;
  onNext: () => void;
}) {
  const score = Number(feedback.score || 0);
  const scoreTone =
    score >= 8
      ? "border-green-500/40 bg-green-500/10 text-green-300"
      : score >= 5
        ? "border-yellow-500/40 bg-yellow-500/10 text-yellow-300"
        : "border-red-500/40 bg-red-500/10 text-red-300";

  const sections = [
    { title: "Strengths", items: feedback.strengths || [], color: "text-green-400", empty: "No strengths noted." },
    { title: "Weaknesses", items: feedback.weaknesses || [], color: "text-red-400", empty: "No weaknesses noted." },
    { title: "Improvement tips", items: feedback.improvement_tips || [], color: "text-blue-400", empty: "No tips available." },
  ];

  return (
    <div className="flex h-full flex-col">
      <div className="mb-5 flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-emerald-400">Evaluation ready</p>
          <h2 className="mt-1 text-xl font-bold text-white sm:text-2xl">AI Feedback</h2>
        </div>
        <div className={`flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl border ${scoreTone}`}>
          <span className="text-2xl font-bold leading-none">{score}</span>
          <span className="text-[10px] opacity-80">/10</span>
        </div>
      </div>

      {submittedAnswer.trim() && (
        <details className="mb-4 rounded-xl border border-gray-800 bg-gray-950/50 p-3.5">
          <summary className="text-xs font-medium text-gray-400 cursor-pointer">Review your submitted answer</summary>
          <pre className="mt-3 max-h-40 overflow-auto whitespace-pre-wrap font-sans text-xs leading-6 text-gray-300">
            {submittedAnswer}
          </pre>
        </details>
      )}

      <div className="space-y-3">
        {sections.map((section) => (
          <div key={section.title} className="rounded-xl border border-gray-800 bg-gray-950/50 p-4">
            <h3 className={`text-sm font-semibold ${section.color}`}>{section.title}</h3>
            <ul className="mt-2 space-y-1.5 text-sm leading-6 text-gray-300">
              {section.items.length > 0 ? (
                section.items.map((item, index) => (
                  <li key={index} className="flex gap-2"><span className={section.color}>-</span><span>{item}</span></li>
                ))
              ) : (
                <li className="text-gray-500">{section.empty}</li>
              )}
            </ul>
          </div>
        ))}

        <div className="rounded-xl border border-gray-800 bg-gray-950/50 p-4">
          <h3 className="text-sm font-semibold text-yellow-400">Ideal answer</h3>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-gray-300">
            {feedback.ideal_answer || "Ideal answer not available."}
          </p>
        </div>
      </div>

      <div className="sticky bottom-0 mt-5 border-t border-gray-800 bg-gray-900/95 pt-4">
        <button
          type="button"
          onClick={onNext}
          className="w-full rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 cursor-pointer"
        >
          {isLast ? "View result" : "Next question ->"}
        </button>
      </div>
    </div>
  );
}
