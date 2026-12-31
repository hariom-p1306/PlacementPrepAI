"use client";

import { useState } from "react";
import { PageShell } from "@/components/ui/PageShell";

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
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleGenerateRoadmap = async () => {
    try {
      setLoading(true);
      setError(null);
      setNotice(null);
      setRoadmap(null);
      const res = await fetch("/api/roadmap", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ goal, currentLevel, duration, focusArea }) });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to generate roadmap.");
        return;
      }
      setRoadmap(data.roadmap);
      setNotice("Roadmap generated successfully.");
    } catch (err) {
      console.error("Roadmap generation failed:", err);
      setError("Something went wrong while generating roadmap.");
    } finally {
      setLoading(false);
    }
  };

  const copyRoadmap = async () => {
    if (!roadmap) return;
    const text = `Roadmap: ${roadmap.title}
Summary: ${roadmap.summary}
Duration: ${roadmap.duration}
Level: ${roadmap.level}

Weekly Plan:
${roadmap.weeklyPlan.map((w) => `${w.week} - ${w.focus}\n${w.tasks.map((t) => `- ${t}`).join("\n")}`).join("\n\n")}

Recommended Projects:
${roadmap.recommendedProjects.map((p) => `- ${p}`).join("\n")}

Interview Focus:
${roadmap.interviewFocus.map((f) => `- ${f}`).join("\n")}

Final Advice:
${roadmap.finalAdvice}`;
    try {
      await navigator.clipboard.writeText(text);
      setNotice("Roadmap copied to clipboard.");
    } catch {
      setError("Could not copy roadmap. Please copy manually.");
    }
  };

  return (
    <PageShell maxWidth="5xl">
      <div className="space-y-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">Personalized plan</div>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">AI Roadmap Generator</h1>
          <p className="max-w-3xl text-sm leading-6 text-gray-400 sm:text-base">Create a practical week-by-week preparation plan based on your goal, level, and timeline.</p>
        </div>

        <section className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 shadow-xl shadow-black/20 sm:p-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-gray-300">Target goal</span>
              <select value={goal} onChange={(e) => setGoal(e.target.value)} className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30">
                <option>Full Stack Developer</option>
                <option>Frontend Developer</option>
                <option>Backend Developer</option>
                <option>DSA + Placements</option>
                <option>Data Analyst</option>
                <option>AI/ML Engineer</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-gray-300">Current level</span>
              <select value={currentLevel} onChange={(e) => setCurrentLevel(e.target.value)} className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30">
                <option>Beginner</option>
                <option>Intermediate</option>
                <option>Advanced</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-gray-300">Duration</span>
              <select value={duration} onChange={(e) => setDuration(e.target.value)} className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30">
                <option>15 Days</option>
                <option>30 Days</option>
                <option>45 Days</option>
                <option>60 Days</option>
                <option>90 Days</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-gray-300">Focus area</span>
              <select value={focusArea} onChange={(e) => setFocusArea(e.target.value)} className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30">
                <option>Placements</option>
                <option>Internships</option>
                <option>DSA Mastery</option>
                <option>Full Stack Projects</option>
                <option>Interview Preparation</option>
              </select>
            </label>
          </div>

          {error && <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</div>}
          {notice && !error && <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">{notice}</div>}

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
          <section className="space-y-5 rounded-2xl border border-gray-800 bg-gray-900/80 p-5 shadow-xl shadow-black/20 sm:p-6">
            <div className="border-b border-gray-800 pb-5">
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-blue-300">{roadmap.duration}</span>
                <span className="rounded-full border border-purple-500/30 bg-purple-500/10 px-3 py-1 text-purple-300">{roadmap.level}</span>
              </div>
              <h2 className="mt-3 text-2xl font-bold text-white">{roadmap.title}</h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-300">{roadmap.summary}</p>
            </div>

            <div>
              <h3 className="text-lg font-semibold text-white mb-3">Weekly plan</h3>
              <div className="grid grid-cols-1 gap-4">
                {roadmap.weeklyPlan?.map((week, index) => (
                  <div key={index} className="rounded-xl border border-gray-800 bg-gray-950/50 p-4">
                    <p className="text-sm font-semibold text-blue-300">{week.week}</p>
                    <p className="mt-1 text-base font-medium text-white">{week.focus}</p>
                    <ul className="mt-3 space-y-2 text-sm text-gray-300">
                      {week.tasks?.map((task, i) => (
                        <li key={i} className="flex gap-2"><span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" /><span>{task}</span></li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-gray-800 bg-gray-950/50 p-4">
                <h3 className="text-base font-semibold text-white mb-3">Recommended projects</h3>
                <ul className="space-y-2 text-sm text-gray-300">
                  {roadmap.recommendedProjects?.map((project, i) => (
                    <li key={i} className="flex gap-2"><span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" /><span>{project}</span></li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-gray-800 bg-gray-950/50 p-4">
                <h3 className="text-base font-semibold text-white mb-3">Interview focus</h3>
                <div className="flex flex-wrap gap-2">
                  {roadmap.interviewFocus?.map((item, i) => (
                    <span key={i} className="rounded-full border border-gray-700 bg-gray-900 px-3 py-1.5 text-xs text-gray-200">{item}</span>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4">
              <h3 className="text-base font-semibold text-blue-200 mb-2">Final advice</h3>
              <p className="text-sm leading-6 text-gray-200">{roadmap.finalAdvice}</p>
            </div>
          </section>
        )}
      </div>
    </PageShell>
  );
}
