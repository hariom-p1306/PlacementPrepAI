"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SignInButton, useUser } from "@clerk/nextjs";

type Feature = {
  title: string;
  description: string;
  path: string;
  badge: string;
  icon: "interview" | "resume" | "matches" | "roadmap" | "mentor" | "letter";
};

type PreviewTab = "match" | "interview" | "roadmap";

const features: Feature[] = [
  {
    title: "AI Mock Interview",
    description: "Practice DSA, HR, DBMS and OOPS questions with AI scoring, strength/weakness breakdown and improvement tips.",
    path: "/interview/start",
    badge: "Most popular",
    icon: "interview",
  },
  {
    title: "Resume Analyzer",
    description: "Get ATS-style scores, strengths, gaps and role-specific suggestions.",
    path: "/resume",
    badge: "Resume",
    icon: "resume",
  },
  {
    title: "JD Matches",
    description: "Compare your resume with a job description and track score trends over time.",
    path: "/history",
    badge: "Grounded",
    icon: "matches",
  },
  {
    title: "AI Roadmap Generator",
    description: "A week-by-week preparation plan built around your goal, level and timeline.",
    path: "/roadmap",
    badge: "Plan",
    icon: "roadmap",
  },
  {
    title: "Mentor Chat",
    description: "Ask anything about placements, DSA, projects or communication, with voice support.",
    path: "/mentor",
    badge: "Guidance",
    icon: "mentor",
  },
  {
    title: "Cover Letter Generator",
    description: "Draft a tailored cover letter from your skills and the job description.",
    path: "/cover-letter",
    badge: "Apply",
    icon: "letter",
  },
];

const benefits = [
  {
    title: "Grounded in your resume",
    description: "Feedback and questions come from your actual resume and JD chunks, not generic advice.",
    tone: "text-blue-300",
  },
  {
    title: "One place for prep",
    description: "Interviews, resume analysis, roadmaps, mentor chat and cover letters together.",
    tone: "text-purple-300",
  },
  {
    title: "Private by default",
    description: "Local-first storage for uploads, with your progress saved to your account.",
    tone: "text-green-300",
  },
];

const steps = [
  { title: "Add resume & JD", description: "Upload a PDF/TXT or paste text, then add the job description." },
  { title: "See grounded gaps", description: "Get matched skills, missing keywords, strengths and score breakdowns." },
  { title: "Practice with AI", description: "Mock interviews and gap-based questions aimed at your weak areas." },
  { title: "Track your growth", description: "Review score trends, past interviews and your dashboard over time." },
];

function FeatureIcon({ name, className = "" }: { name: Feature["icon"]; className?: string }) {
  const common = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className,
  };

  switch (name) {
    case "interview":
      return <svg {...common}><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v4M8 23h8" /></svg>;
    case "resume":
      return <svg {...common}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M9 13h6M9 17h6" /></svg>;
    case "matches":
      return <svg {...common}><path d="M3 3v18h18" /><path d="M7 15l4-4 3 3 6-7" /></svg>;
    case "roadmap":
      return <svg {...common}><circle cx="6" cy="18" r="2" /><circle cx="18" cy="6" r="2" /><path d="M8 18h4a4 4 0 0 0 4-4V8" /></svg>;
    case "mentor":
      return <svg {...common}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /><path d="M8 10h8M8 13h5" /></svg>;
    case "letter":
      return <svg {...common}><rect x="2" y="4" width="20" height="16" rx="2" /><path d="M2 6l10 7 10-7" /></svg>;
  }
}

function BrandMark({ size = "md" }: { size?: "sm" | "md" }) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-xl border border-blue-500/40 bg-gradient-to-br from-blue-500/25 to-purple-500/15 font-bold text-blue-300 ${
        size === "sm" ? "h-8 w-8 text-xs" : "h-10 w-10 text-base"
      }`}
    >
      P
    </span>
  );
}

function MatchPreview() {
  const metrics = [
    { label: "JD match", value: "84%", color: "text-green-400" },
    { label: "ATS", value: "78%", color: "text-yellow-400" },
    { label: "Skills", value: "86%", color: "text-blue-400" },
    { label: "Keywords", value: "80%", color: "text-purple-400" },
  ];

  return (
    <div className="animate-fade-up space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Resume vs JD</p>
          <h3 className="mt-1 text-base font-semibold text-white">Full Stack Developer</h3>
        </div>
        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
          Grounded
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {metrics.map((metric) => (
          <div key={metric.label} className="rounded-xl border border-gray-800 bg-gray-950/70 p-3 text-center">
            <p className="text-[11px] text-gray-500">{metric.label}</p>
            <p className={`mt-1 text-xl font-bold ${metric.color}`}>{metric.value}</p>
          </div>
        ))}
      </div>

      <div>
        <div className="mb-1.5 flex justify-between text-xs text-gray-400"><span>Overall fit</span><span>84%</span></div>
        <div className="h-2 overflow-hidden rounded-full bg-gray-800">
          <div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-green-400" style={{ width: "84%" }} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="rounded-xl border border-gray-800 bg-gray-950/50 p-3">
          <p className="mb-2 text-xs font-medium text-green-400">Matched skills</p>
          <div className="flex flex-wrap gap-1.5">
            {["React", "Node.js", "PostgreSQL"].map((chip) => (
              <span key={chip} className="rounded-full bg-green-500/10 px-2 py-0.5 text-[11px] text-green-300">{chip}</span>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-gray-800 bg-gray-950/50 p-3">
          <p className="mb-2 text-xs font-medium text-yellow-400">Missing skills</p>
          <div className="flex flex-wrap gap-1.5">
            {["Docker", "CI/CD"].map((chip) => (
              <span key={chip} className="rounded-full bg-yellow-500/10 px-2 py-0.5 text-[11px] text-yellow-300">{chip}</span>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-3.5">
        <p className="text-xs font-medium text-blue-300">AI feedback</p>
        <p className="mt-1.5 text-xs leading-5 text-gray-300">
          Strong frontend fundamentals. Add containerization and deployment experience to close the gap for this role.
        </p>
      </div>
    </div>
  );
}

function InterviewPreview() {
  return (
    <div className="animate-fade-up space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Mock interview</p>
          <h3 className="mt-1 text-base font-semibold text-white">DSA - Arrays</h3>
        </div>
        <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 text-[11px] font-medium text-blue-300">
          Q1 of 3
        </span>
      </div>

      <div className="rounded-xl border border-gray-800 bg-gray-950/60 p-4">
        <p className="text-sm font-medium leading-6 text-gray-100">
          Given an array of integers, find the length of the longest subarray with a given sum.
        </p>
        <p className="mt-2 text-xs text-gray-500">Difficulty: Medium - Explain your approach before coding.</p>
      </div>

      <div className="rounded-xl border border-gray-800 bg-gray-950/60 p-4">
        <p className="text-xs font-medium text-gray-500">AI evaluation of your last answer</p>
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-sm font-semibold text-white">Score</span>
          <span className="rounded-lg border border-green-500/30 bg-green-500/10 px-3 py-1 text-sm font-bold text-green-400">8/10</span>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="rounded-lg bg-gray-900/70 p-3 text-xs text-gray-300"><span className="font-medium text-green-400">Strength: </span>Clear sliding-window intuition.</div>
          <div className="rounded-lg bg-gray-900/70 p-3 text-xs text-gray-300"><span className="font-medium text-yellow-400">Tip: </span>Call out edge cases with negatives.</div>
        </div>
      </div>

      <div className="flex items-center justify-between rounded-xl border border-gray-800 bg-gray-950/40 px-4 py-3 text-xs text-gray-500">
        <span>Streak: 4 days</span>
        <span>Saved to your history</span>
      </div>
    </div>
  );
}

function RoadmapPreview() {
  const weeks = [
    { week: "Week 1", focus: "Core fundamentals", progress: 100, color: "bg-green-500" },
    { week: "Week 2-3", focus: "Projects + DSA patterns", progress: 60, color: "bg-blue-500" },
    { week: "Week 4", focus: "Mock interviews + revision", progress: 20, color: "bg-purple-500" },
  ];

  return (
    <div className="animate-fade-up space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">AI roadmap</p>
          <h3 className="mt-1 text-base font-semibold text-white">30 Days - Full Stack</h3>
        </div>
        <span className="rounded-full border border-purple-500/30 bg-purple-500/10 px-2.5 py-1 text-[11px] font-medium text-purple-300">
          Personalized
        </span>
      </div>

      <div className="space-y-3">
        {weeks.map((item) => (
          <div key={item.week} className="rounded-xl border border-gray-800 bg-gray-950/60 p-4">
            <div className="mb-2 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-blue-300">{item.week}</p>
                <p className="mt-0.5 text-sm font-medium text-white">{item.focus}</p>
              </div>
              <span className="text-xs font-semibold text-gray-400">{item.progress}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-gray-800">
              <div className={`h-full rounded-full ${item.color}`} style={{ width: `${item.progress}%` }} />
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-3.5">
        <p className="text-xs font-medium text-blue-300">Recommended focus</p>
        <p className="mt-1.5 text-xs leading-5 text-gray-300">
          Ship one API-backed project, revise SQL joins, and run two timed mock interviews.
        </p>
      </div>
    </div>
  );
}

function InteractivePreview() {
  const [tab, setTab] = useState<PreviewTab>("match");

  const tabs: { id: PreviewTab; label: string }[] = [
    { id: "match", label: "JD Match" },
    { id: "interview", label: "Interview" },
    { id: "roadmap", label: "Roadmap" },
  ];

  return (
    <div className="animate-fade-up-delay relative mx-auto w-full max-w-xl">
      <div className="pointer-events-none absolute -inset-8 rounded-[36px] bg-[radial-gradient(ellipse_at_center,rgba(59,130,246,0.25),rgba(168,85,247,0.12)_45%,transparent_72%)] blur-2xl" />
      <div className="relative overflow-hidden rounded-2xl border border-gray-700/80 bg-gray-900/95 shadow-2xl shadow-black/50 ring-1 ring-blue-500/10">
        {/* Window chrome */}
        <div className="flex items-center justify-between gap-3 border-b border-gray-800 bg-gray-950/90 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-red-400/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-yellow-400/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-green-400/70" />
            <span className="ml-2 text-xs text-gray-500">PlacementPrep AI</span>
          </div>
          <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-300">
            Interactive preview
          </span>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-3 gap-1 border-b border-gray-800 bg-gray-950/50 p-1.5">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer sm:text-sm ${
                tab === item.id
                  ? "bg-blue-600 text-white shadow-sm shadow-blue-950/50"
                  : "text-gray-400 hover:bg-gray-800/80 hover:text-gray-200"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6">
          {tab === "match" && <MatchPreview />}
          {tab === "interview" && <InterviewPreview />}
          {tab === "roadmap" && <RoadmapPreview />}
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const router = useRouter();
  const { isSignedIn, isLoaded } = useUser();

  const primaryAction = (label = "Start Interview") => (
    <button
      onClick={() => router.push("/interview/start")}
      className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-7 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 ring-1 ring-blue-400/30 transition hover:bg-blue-500 hover:shadow-blue-500/35 cursor-pointer sm:text-base"
    >
      {label}
    </button>
  );

  const signInAction = (
    <SignInButton mode="modal">
      <button className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-7 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 ring-1 ring-blue-400/30 transition hover:bg-blue-500 hover:shadow-blue-500/35 cursor-pointer sm:text-base">
        Get Started
      </button>
    </SignInButton>
  );

  return (
    <main className="min-h-screen text-white">
      {/* Hero stage */}
      <section className="relative overflow-hidden border-b border-gray-800/60">
        <div className="hero-grid pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-blue-600/15 blur-[120px]" />
        <div className="pointer-events-none absolute bottom-0 right-0 h-[360px] w-[520px] rounded-full bg-purple-600/10 blur-[120px]" />

        <div className="relative mx-auto max-w-7xl px-4 pb-16 pt-12 sm:px-6 md:px-8 md:pb-24 md:pt-16">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-2 lg:gap-12">
            <div className="animate-fade-up text-center lg:text-left">
              <div className="mb-6 inline-flex items-center gap-2.5 rounded-full border border-gray-700 bg-gray-900/70 px-3 py-1.5 backdrop-blur-sm">
                <BrandMark size="sm" />
                <span className="text-xs font-medium text-gray-300 sm:text-sm">PlacementPrep AI</span>
                <span className="h-1 w-1 rounded-full bg-gray-600" />
                <span className="text-xs text-blue-300">Placement prep, focused</span>
              </div>

              <h1 className="text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl">
                Prepare smarter.{" "}
                <span className="bg-gradient-to-r from-blue-400 via-sky-300 to-purple-400 bg-clip-text text-transparent">
                  Get placed faster.
                </span>
              </h1>

              <p className="mx-auto mt-6 max-w-xl text-base leading-7 text-gray-400 sm:text-lg lg:mx-0">
                Practice AI mock interviews, match your resume to real job descriptions, and get feedback grounded in your own preparation gaps.
              </p>

              <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row lg:items-start">
                {!isLoaded ? (
                  <div className="h-12 w-40 animate-pulse rounded-xl bg-gray-800" />
                ) : isSignedIn ? (
                  primaryAction()
                ) : (
                  signInAction
                )}
                <a
                  href="#features"
                  className="inline-flex items-center justify-center rounded-xl border border-gray-700 bg-gray-900/70 px-7 py-3.5 text-sm font-semibold text-gray-200 backdrop-blur-sm transition hover:bg-gray-800 sm:text-base"
                >
                  Explore features
                </a>
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-gray-500 lg:justify-start">
                <span>Resume + JD grounded feedback</span>
                <span className="hidden h-1 w-1 rounded-full bg-gray-600 sm:inline-block" />
                <span>3-question mock interviews</span>
                <span className="hidden h-1 w-1 rounded-full bg-gray-600 sm:inline-block" />
                <span>Score trends &amp; history</span>
              </div>
            </div>

            <InteractivePreview />
          </div>
        </div>
      </section>

      {/* Features: asymmetric layout, featured card + 5 companions */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 md:px-8 md:py-24">
        <div className="mb-10 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-blue-400">Your toolkit</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Everything you need, in one workspace
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-gray-400 sm:text-base">
            Start with one tool or follow the full flow from resume to interview.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {features.map((feature, index) => {
            const isFeatured = index === 0;
            const spanClass = isFeatured
              ? "sm:col-span-2 lg:col-span-4"
              : index === 1
                ? "lg:col-span-2"
                : "lg:col-span-3";

            return (
              <div key={feature.title} className={spanClass}>
                {(() => {
                  const card = (
                    <div
                      className={`group flex h-full flex-col rounded-2xl p-6 transition duration-200 hover:-translate-y-0.5 cursor-pointer ${
                        isFeatured
                          ? "border border-blue-500/35 bg-gradient-to-br from-blue-600/15 via-gray-900/90 to-purple-600/10 shadow-xl shadow-blue-950/30 hover:border-blue-400/60"
                          : "border border-gray-800 bg-gray-900/70 hover:border-blue-500/40 hover:bg-gray-900"
                      }`}
                    >
                      <div className="mb-4 flex items-center justify-between gap-3">
                        <span
                          className={`flex h-11 w-11 items-center justify-center rounded-xl border ${
                            isFeatured
                              ? "border-blue-400/40 bg-blue-500/20 text-blue-200"
                              : "border-gray-700 bg-gray-800/80 text-blue-300"
                          }`}
                        >
                          <FeatureIcon name={feature.icon} />
                        </span>
                        <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${isFeatured ? "bg-blue-500/20 text-blue-200" : "border border-gray-700 bg-gray-950 text-gray-400"}`}>
                          {feature.badge}
                        </span>
                      </div>
                      <h3 className={`font-semibold text-white ${isFeatured ? "text-xl sm:text-2xl" : "text-lg"}`}>
                        {feature.title}
                      </h3>
                      <p className="mt-2 flex-1 text-sm leading-6 text-gray-400">{feature.description}</p>

                      {isFeatured && (
                        <div className="mt-5 flex flex-wrap gap-2">
                          {["DSA", "HR", "DBMS", "OOPS"].map((chip) => (
                            <span key={chip} className="rounded-lg border border-gray-700 bg-gray-950/70 px-2.5 py-1 text-[11px] text-gray-300">{chip}</span>
                          ))}
                        </div>
                      )}

                      <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-blue-400 transition group-hover:gap-2.5">
                        Open <span aria-hidden="true">-&gt;</span>
                      </span>
                    </div>
                  );

                  return isSignedIn ? (
                    <button type="button" onClick={() => router.push(feature.path)} className="text-left w-full h-full cursor-pointer">
                      {card}
                    </button>
                  ) : (
                    <SignInButton mode="modal">
                      <button type="button" className="text-left w-full h-full cursor-pointer">{card}</button>
                    </SignInButton>
                  );
                })()}
              </div>
            );
          })}
        </div>
      </section>

      {/* Benefits: horizontal strip, no repeated cards */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 md:px-8 md:pb-24">
        <div className="overflow-hidden rounded-2xl border border-gray-800 bg-gray-900/40">
          <div className="grid grid-cols-1 divide-y divide-gray-800 md:grid-cols-3 md:divide-x md:divide-y-0">
            {benefits.map((benefit) => (
              <div key={benefit.title} className="p-6 sm:p-7">
                <p className={`text-xs font-semibold uppercase tracking-wider ${benefit.tone}`}>+ {benefit.title}</p>
                <p className="mt-3 text-sm leading-6 text-gray-400">{benefit.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works: connected timeline, no boxes */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 md:px-8 md:pb-24">
        <div className="mb-12 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-blue-400">How it works</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            From resume to interview-ready
          </h2>
        </div>

        <div className="relative grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          <div className="pointer-events-none absolute left-0 right-0 top-6 hidden h-px bg-gradient-to-r from-blue-500/40 via-purple-500/30 to-transparent lg:block" />
          {steps.map((step, index) => (
            <div key={step.title} className="relative">
              <div className="relative z-10 mb-5 flex h-12 w-12 items-center justify-center rounded-xl border border-blue-500/40 bg-gray-950 text-base font-bold text-blue-300 shadow-lg shadow-blue-950/40">
                0{index + 1}
              </div>
              <h3 className="text-base font-semibold text-white">{step.title}</h3>
              <p className="mt-2 text-sm leading-6 text-gray-400">{step.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Final CTA: gradient band */}
      <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 md:px-8 md:pb-28">
        <div className="relative overflow-hidden rounded-2xl border border-blue-500/30 bg-gradient-to-br from-blue-600/20 via-gray-900/90 to-purple-600/20 p-8 text-center sm:p-12">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(59,130,246,0.22),transparent_60%)]" />
          <div className="relative">
            <p className="text-xs font-semibold uppercase tracking-widest text-blue-300">Your next step</p>
            <h2 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-4xl">
              Turn preparation into an offer
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-6 text-gray-300 sm:text-base">
              Run a 3-question mock interview or match your resume against a job description to see exactly where to focus.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              {!isLoaded ? (
                <div className="h-12 w-40 animate-pulse rounded-xl bg-gray-800" />
              ) : isSignedIn ? (
                primaryAction("Start Practicing")
              ) : (
                signInAction
              )}
              <button
                type="button"
                onClick={() => isSignedIn && router.push("/resume")}
                className="inline-flex items-center justify-center rounded-xl border border-gray-600 bg-gray-900/80 px-6 py-3.5 text-sm font-semibold text-gray-200 transition hover:bg-gray-800 cursor-pointer"
              >
                {isSignedIn ? "Match resume with JD" : "Explore features above"}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-gray-800/80 bg-gray-950/60">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-6 text-xs text-gray-500 sm:flex-row sm:px-6 md:px-8">
          <div className="flex items-center gap-2.5">
            <BrandMark size="sm" />
            <span>PlacementPrep AI - Practice. Improve. Get hired.</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a href="/interview/start" className="hover:text-gray-300">Interviews</a>
            <a href="/resume" className="hover:text-gray-300">Resume</a>
            <a href="/history" className="hover:text-gray-300">JD Matches</a>
            <a href="/roadmap" className="hover:text-gray-300">Roadmap</a>
          </div>
        </div>
      </footer>
    </main>
  );
}
