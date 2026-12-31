"use client";

import { useState } from "react";

type RoadmapData = {
  title: string;
  summary: string;
  duration: string;
  level: string;
  weeklyPlan: { week: string; focus: string; tasks: string[] }[];
  recommendedProjects: string[];
  interviewFocus: string[];
  finalAdvice: string;
};

export default function RoadmapPage() {
  const [goal, setGoal] = useState("Full Stack Developer");
  const [currentLevel, setCurrentLevel] = useState("Beginner");
  const [duration, setDuration] = useState("30 Days");
  const [focusArea, setFocusArea] = useState("Placements");
  const [loading, setLoading] = useState(false);
  const [roadmap, setRoadmap] = useState<RoadmapData | null>(null);

  const handleGenerateRoadmap = async () => {
    try {
      setLoading(true);
      setRoadmap(null);
      const res = await fetch("/api/roadmap", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ goal, currentLevel, duration, focusArea }) });
      const data = await res.json();
      if (!res.ok) { alert(data.error || "Failed to generate roadmap"); return; }
      setRoadmap(data.roadmap);
    } catch (error) {
      console.error("Roadmap generation failed:", error);
      alert("Something went wrong while generating roadmap.");
    } finally { setLoading(false); }
  };

  const copyRoadmap = async () => {
    if (!roadmap) return;
    const text = `
${roadmap.title}
${roadmap.summary}

Duration: ${roadmap.duration}
Level: ${roadmap.level}

Weekly Plan:
${roadmap.weeklyPlan.map((week) => `${week.week} - ${week.focus}\n${week.tasks.map((task) => `- ${task}`).join("\n")}`).join("\n\n")}

Recommended Projects:
${roadmap.recommendedProjects.map((p) => `- ${p}`).join("\n")}

Interview Focus:
${roadmap.interviewFocus.map((item) => `- ${item}`).join("\n")}

Final Advice:
${roadmap.finalAdvice}
    `.trim();
    await navigator.clipboard.writeText(text);
    alert("Roadmap copied!");
  };

  return (
    <main className="min-h-screen px-4 py-8 sm:px-6 md:px-8 md:py-10">
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">Personalized plan</div>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">AI Roadmap Generator</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-400 sm:text-base">Get a practical, week-by-week plan based on your goal, level, and timeline.</p>
        </div>

        <section className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 sm:p-6 shadow-xl shadow-black/20">
          <div className="mb-5">
            <h2 className="text-lg font-semibold text-white">Build your roadmap</h2>
            <p className="text-sm text-gray-400">Choose what you want to achieve and how much time you have.</p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-gray-300">Goal</span>
              <select value={goal} onChange={(e) => setGoal(e.target.value)} className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30">
                <option>Full Stack Developer</option><option>Frontend Developer</option><option>Backend Developer</option><option>DSA Preparation</option><option>Internship Preparation</option><option>Placement Preparation</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-gray-300">Current level</span>
              <select value={currentLevel} onChange={(e) => setCurrentLevel(e.target.value)} className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30">
                <option>Beginner</option><option>Intermediate</option><option>Advanced</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-gray-300">Duration</span>
              <select value={duration} onChange={(e) => setDuration(e.target.value)} className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30">
                <option>7 Days</option><option>15 Days</option><option>30 Days</option><option>60 Days</option><option>90 Days</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-gray-300">Focus area</span>
              <select value={focusArea} onChange={(e) => setFocusArea(e.target.value)} className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30">
                <option>Placements</option><option>Internships</option><option>Projects</option><option>DSA + Development</option><option>Interview Preparation</option>
              </select>
            </label>
          </div>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <button type="button" onClick={handleGenerateRoadmap} disabled={loading} className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer">
              {loading ? "Generating roadmap..." : "Generate roadmap"}
            </button>
            {roadmap && (
              <button type="button" onClick={copyRoadmap} className="inline-flex items-center justify-center rounded-xl border border-gray-700 bg-gray-900 px-6 py-3 text-sm font-semibold text-gray-200 transition hover:bg-gray-800 cursor-pointer">
                Copy roadmap
              </button>
            )}
          </div>
        </section>

        {roadmap && (
          <div className="space-y-6">
            <section className="rounded-2xl border border-gray-800 bg-gray-900/80 p-6 shadow-xl shadow-black/20">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <p className="text-sm font-medium text-blue-300">Your plan</p>
                  <h2 className="mt-1 text-2xl font-bold text-white">{roadmap.title}</h2>
                  <p className="mt-3 max-w-3xl text-sm leading-7 text-gray-300">{roadmap.summary}</p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1.5 text-blue-300">{roadmap.duration}</span>
                  <span className="rounded-full border border-green-500/30 bg-green-500/10 px-3 py-1.5 text-green-300">{roadmap.level}</span>
                  <span className="rounded-full border border-purple-500/30 bg-purple-500/10 px-3 py-1.5 text-purple-300">{focusArea}</span>
                </div>
              </div>
            </section>

            <section>
              <div className="mb-4">
                <h2 className="text-xl font-semibold text-white">Weekly plan</h2>
                <p className="text-sm text-gray-400">Follow one week at a time.</p>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {roadmap.weeklyPlan?.map((week, index) => (
                  <div key={index} className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5">
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-blue-300">{week.week}</p>
                        <h3 className="mt-1 text-base font-semibold text-white">{week.focus}</h3>
                      </div>
                      <span className="rounded-lg bg-gray-800 px-2.5 py-1 text-xs text-gray-400">{week.tasks?.length || 0} tasks</span>
                    </div>
                    <ul className="space-y-2 text-sm text-gray-300">
                      {week.tasks?.map((task, taskIndex) => (
                        <li key={taskIndex} className="flex gap-2"><span className="mt-0.5 text-blue-400">-</span><span className="leading-6">{task}</span></li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 sm:p-6">
                <h2 className="text-lg font-semibold text-white mb-4">Recommended projects</h2>
                <ul className="space-y-2 text-sm text-gray-300">
                  {roadmap.recommendedProjects?.map((project, index) => (
                    <li key={index} className="flex gap-2"><span className="mt-0.5 text-green-400">-</span><span className="leading-6">{project}</span></li>
                  ))}
                </ul>
              </section>

              <section className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 sm:p-6">
                <h2 className="text-lg font-semibold text-white mb-4">Interview focus</h2>
                <ul className="space-y-2 text-sm text-gray-300">
                  {roadmap.interviewFocus?.map((item, index) => (
                    <li key={index} className="flex gap-2"><span className="mt-0.5 text-yellow-400">-</span><span className="leading-6">{item}</span></li>
                  ))}
                </ul>
              </section>
            </div>

            <section className="rounded-2xl border border-blue-500/20 bg-blue-500/5 p-5 sm:p-6">
              <h2 className="text-lg font-semibold text-white mb-2">Final advice</h2>
              <p className="text-sm leading-7 text-gray-300">{roadmap.finalAdvice}</p>
            </section>
          </div>
        )}

        {!roadmap && !loading && (
          <div className="rounded-2xl border border-dashed border-gray-800 bg-gray-900/40 p-8 text-center">
            <p className="text-sm font-medium text-gray-300">No roadmap generated yet</p>
            <p className="mt-2 text-sm text-gray-500">Pick your goal and duration above, then generate a plan.</p>
          </div>
        )}
      </div>
    </main>
  );
}
