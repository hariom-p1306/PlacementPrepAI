"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useInterviewStore } from "@/features/interview/interview.store";
import { DSA_QUESTIONS } from "@/data/dsaQuestions";

const interviewCategories = [
  {
    label: "DSA",
    value: "DSA",
    badge: "DSA",
    description: "Coding, problem-solving, and logic building.",
  },
  {
    label: "HR",
    value: "HR",
    badge: "HR",
    description: "Communication, behavior, and personality questions.",
  },
  {
    label: "DBMS",
    value: "DBMS",
    badge: "DB",
    description: "Database, SQL, keys, joins, and transactions.",
  },
  {
    label: "OOPS",
    value: "OOPS",
    badge: "OO",
    description: "Object-oriented programming concepts.",
  },
];

const difficultyLevels = [
  {
    label: "Easy",
    description: "Basic fresher-level questions",
  },
  {
    label: "Medium",
    description: "Concept + explanation based questions",
  },
  {
    label: "Hard",
    description: "Advanced scenario-based questions",
  },
];

const topicsByCategory: Record<string, string[]> = {
  DSA: [],
  HR: [
    "Introduction",
    "Strengths & Weaknesses",
    "Projects",
    "Teamwork",
    "Challenges",
    "Internship",
  ],
  DBMS: [
    "Keys",
    "Normalization",
    "Joins",
    "Indexing",
    "Transactions",
    "ACID",
    "SQL Basics",
  ],
  OOPS: [
    "Class & Object",
    "Inheritance",
    "Polymorphism",
    "Encapsulation",
    "Abstraction",
    "Interface",
    "Constructor",
  ],
};

const nonDsaDifficulties = ["Easy", "Medium", "Hard"];

export default function StartPage() {
  const router = useRouter();
  const reset = useInterviewStore((state) => state.reset);

  const [selected, setSelected] = useState("DSA");
  const [topic, setTopic] = useState("Array");
  const [difficulty, setDifficulty] = useState("Easy");
  const [questionCount, setQuestionCount] = useState<number>(5);
  const [useResume, setUseResume] = useState(true);

  // Derive DSA topics directly from the question bank.
  const dsaTopics = useMemo(
    () => [...new Set(DSA_QUESTIONS.map((question) => question.topic))],
    []
  );

  // Get only difficulties that have questions for the selected topic.
  const availableDifficulties = useMemo(() => {
    if (selected !== "DSA") {
      return nonDsaDifficulties;
    }

    return difficultyLevels
      .map((level) => level.label)
      .filter((level) =>
        DSA_QUESTIONS.some(
          (question) =>
            question.topic === topic && question.difficulty === level
        )
      );
  }, [selected, topic]);

  const availableTopics =
    selected === "DSA" ? dsaTopics : topicsByCategory[selected] || [];

  const handleCategoryChange = (category: string) => {
    const nextTopics =
      category === "DSA" ? dsaTopics : topicsByCategory[category] || [];

    const nextTopic = nextTopics[0] || "";

    setSelected(category);
    setTopic(nextTopic);

    if (category === "DSA") {
      const firstAvailableDifficulty =
        difficultyLevels.find((level) =>
          DSA_QUESTIONS.some(
            (question) =>
              question.topic === nextTopic &&
              question.difficulty === level.label
          )
        )?.label || "Easy";

      setDifficulty(firstAvailableDifficulty);
    } else {
      setDifficulty("Easy");
    }
  };

  const handleTopicChange = (nextTopic: string) => {
    setTopic(nextTopic);

    if (selected === "DSA") {
      const firstAvailableDifficulty =
        difficultyLevels.find((level) =>
          DSA_QUESTIONS.some(
            (question) =>
              question.topic === nextTopic &&
              question.difficulty === level.label
          )
        )?.label || "Easy";

      setDifficulty(firstAvailableDifficulty);
    }
  };

  const canStart =
    Boolean(selected) &&
    Boolean(topic) &&
    availableDifficulties.includes(difficulty);

  const handleStart = () => {
    if (!canStart) return;

    const interviewConfig = {
      interviewType: selected,
      topic,
      difficulty,
      questionCount,
      useResume,
    };

    reset();
    localStorage.setItem("interviewConfig", JSON.stringify(interviewConfig));

    router.push("/interview/session");
  };

  return (
    <main className="min-h-screen px-4 py-8 sm:px-6 md:px-8 md:py-10">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8 text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">
            AI mock interview
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl md:text-5xl">
            Practice your interview
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-gray-400 sm:text-base">
            Choose a category, topic, and difficulty. You&apos;ll get focused questions with AI evaluation and feedback.
          </p>
        </div>

        <div className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 shadow-xl shadow-black/20 sm:p-6 md:p-8">
          <div className="mb-8">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600/15 text-sm font-semibold text-blue-300">
                1
              </span>
              <div>
                <h2 className="text-lg font-semibold text-white">Select interview type</h2>
                <p className="text-sm text-gray-500">What do you want to practice?</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {interviewCategories.map((category) => {
                const isActive = selected === category.value;
                return (
                  <button
                    key={category.value}
                    onClick={() => handleCategoryChange(category.value)}
                    className={`rounded-xl border p-4 text-left transition cursor-pointer ${
                      isActive
                        ? "border-blue-500/60 bg-blue-600/10 shadow-lg shadow-blue-950/20"
                        : "border-gray-700 bg-gray-950/40 hover:border-gray-500 hover:bg-gray-950/70"
                    }`}
                    type="button"
                  >
                    <div className="mb-2 flex items-center gap-3">
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-lg border text-xs font-bold tracking-wide ${
                          isActive
                            ? "border-blue-500/40 bg-blue-500/15 text-blue-300"
                            : "border-gray-700 bg-gray-800 text-gray-300"
                        }`}
                      >
                        {category.badge}
                      </span>
                      <span className="text-base font-semibold text-white">
                        {category.label}
                      </span>
                      {isActive && (
                        <span className="ml-auto rounded-full bg-blue-500/15 px-2.5 py-1 text-[11px] font-medium text-blue-300">
                          Selected
                        </span>
                      )}
                    </div>
                    <p className="text-sm leading-6 text-gray-400">
                      {category.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div>
              <div className="mb-4 flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600/15 text-sm font-semibold text-blue-300">
                  2
                </span>
                <div>
                  <h2 className="text-lg font-semibold text-white">Select topic</h2>
                  <p className="text-sm text-gray-500">Focused area for this session.</p>
                </div>
              </div>

              <label className="block">
                <span className="mb-2 block text-sm font-medium text-gray-300">Topic</span>
                <select
                  value={topic}
                  onChange={(event) => handleTopicChange(event.target.value)}
                  className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                >
                  {availableTopics.map((topicName) => (
                    <option key={topicName} value={topicName}>
                      {topicName}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div>
              <div className="mb-4 flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600/15 text-sm font-semibold text-blue-300">
                  3
                </span>
                <div>
                  <h2 className="text-lg font-semibold text-white">Select difficulty</h2>
                  <p className="text-sm text-gray-500">Pick a level you want to practice.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-3">
                {difficultyLevels.map((level) => {
                  const isAvailable = availableDifficulties.includes(level.label);
                  const isActive = difficulty === level.label;

                  return (
                    <button
                      key={level.label}
                      onClick={() => isAvailable && setDifficulty(level.label)}
                      disabled={!isAvailable}
                      className={`rounded-xl border p-4 text-left transition ${
                        !isAvailable
                          ? "cursor-not-allowed border-gray-800 bg-gray-950/30 opacity-45"
                          : isActive
                            ? "cursor-pointer border-green-500/60 bg-green-600/10 shadow-lg shadow-green-950/20"
                            : "cursor-pointer border-gray-700 bg-gray-950/40 hover:border-gray-500"
                      }`}
                      type="button"
                    >
                      <p
                        className={`font-semibold ${
                          isActive ? "text-green-300" : "text-white"
                        }`}
                      >
                        {level.label}
                      </p>
                      <p className="mt-1 text-xs leading-5 text-gray-400">
                        {isAvailable ? level.description : "No questions available yet"}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mb-6 rounded-xl border border-gray-800 bg-gray-950/50 p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h3 className="font-semibold text-white">Session setup</h3>
              <span className="text-xs text-gray-500">{questionCount} questions per session</span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-gray-800 bg-gray-900/70 p-3">
                <p className="mb-1 text-xs text-gray-500">Type</p>
                <p className="font-semibold text-blue-300">{selected}</p>
              </div>
              <div className="rounded-lg border border-gray-800 bg-gray-900/70 p-3">
                <p className="mb-1 text-xs text-gray-500">Topic</p>
                <p className="font-semibold text-purple-300">{topic}</p>
              </div>
              <div className="rounded-lg border border-gray-800 bg-gray-900/70 p-3">
                <p className="mb-1 text-xs text-gray-500">Difficulty</p>
                <p className="font-semibold text-green-300">{difficulty}</p>
              </div>
            </div>

            {selected !== "DSA" && (
              <label className="mt-4 flex cursor-pointer items-center gap-3 rounded-lg border border-gray-800 bg-gray-900/60 px-3 py-3 text-sm text-gray-300">
                <input
                  type="checkbox"
                  checked={useResume}
                  onChange={(e) => setUseResume(e.target.checked)}
                  className="h-4 w-4 accent-blue-500"
                />
                <span>
                  <span className="font-medium text-gray-200">Personalize from my resume</span>
                  <span className="block text-xs text-gray-500">Uses your uploaded resume/JD chunks for grounded HR/DBMS/OOPS questions when available.</span>
                </span>
              </label>
            )}
          </div>

          <div className="mb-6 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
            <div className="rounded-xl border border-gray-800 bg-gray-950/40 p-3 text-gray-300">
              <span className="mr-2 text-blue-400">1.</span>Real interview-style questions
            </div>
            <div className="rounded-xl border border-gray-800 bg-gray-950/40 p-3 text-gray-300">
              <span className="mr-2 text-blue-400">2.</span>AI evaluation and feedback
            </div>
            <div className="rounded-xl border border-gray-800 bg-gray-950/40 p-3 text-gray-300">
              <span className="mr-2 text-blue-400">3.</span>Score tracking in your history
            </div>
          </div>

          <div className="mb-4 flex flex-wrap items-center justify-center gap-2">
            <span className="text-xs font-medium text-gray-400">Questions:</span>
            {[
              { count: 3, label: "3 (Quick)" },
              { count: 5, label: "5 (Standard)" },
              { count: 8, label: "8 (Full)" },
            ].map((opt) => (
              <button
                key={opt.count}
                type="button"
                onClick={() => setQuestionCount(opt.count)}
                className={`rounded-xl border px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                  questionCount === opt.count
                    ? "border-blue-500 bg-blue-500/20 text-blue-200"
                    : "border-gray-700 bg-gray-900 text-gray-400 hover:border-gray-600"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            onClick={handleStart}
            disabled={!canStart}
            className={`w-full rounded-xl px-6 py-3.5 text-base font-semibold transition ${
              canStart
                ? "bg-blue-600 text-white hover:bg-blue-500 cursor-pointer"
                : "cursor-not-allowed bg-gray-700 text-gray-300"
            }`}
            type="button"
          >
            Start interview
          </button>

          <p className="mt-4 text-center text-xs text-gray-500">
            Your setup is saved locally and used to generate the session.
          </p>
        </div>
      </div>
    </main>
  );
}
