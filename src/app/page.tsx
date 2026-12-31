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
    description: "Practice DSA, HR, DBMS and OOPS with AI scoring, strengths, weaknesses and improvement tips.",
    path: "/interview/start",
    badge: "Most popular",
    icon: "interview",
  },
  {
    title: "Resume Analyzer",
    description: "Get ATS-style scores, strengths, gaps and role-specific resume suggestions.",
    path: "/resume",
    badge: "Resume",
    icon: "resume",
  },
  {
    title: "JD Matches",
    description: "Compare your resume with a job description and track grounded match scores over time.",
    path: "/history",
    badge: "Grounded",
    icon: "matches",
  },
  {
    title: "AI Roadmap Generator",
    description: "Get a week-by-week preparation plan built around your goal, level and timeline.",
    path: "/roadmap",
    badge: "Planning",
    icon: "roadmap",
  },
  {
    title: "AI Mentor Chat",
    description: "Ask placement questions, get study guidance, and practice with voice support.",
    path: "/mentor",
    badge: "Live help",
    icon: "mentor",
  },
  {
    title: "Cover Letter Generator",
    description: "Create tailored cover letters for roles and companies in a clean, editable format.",
    path: "/cover-letter",
    badge: "Writing",
    icon: "letter",
  },
];

const previewTabs: { id: PreviewTab; label: string }[] = [
  { id: "match", label: "JD Match" },
  { id: "interview", label: "Interview" },
  { id: "roadmap", label: "Roadmap" },
];

function FeatureIcon({ icon }: { icon: Feature["icon"] }) {
  const common = "h-5 w-5";
  switch (icon) {
    case "interview":
      return (
        <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
          <path d="M19 11a7 7 0 0 1-14 0" />
          <path d="M12 18v3" />
        </svg>
      );
    case "resume":
      return (
        <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7z" />
          <path d="M14 2v5h5" />
          <path d="M9 13h6M9 17h4" />
        </svg>
      );
    case "matches":
      return (
        <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
          <path d="M8 11h6M11 8v6" />
        </svg>
      );
    case "roadmap":
      return (
        <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 6h6l3 6h9" />
          <path d="M3 18h6l3-6" />
          <circle cx="18" cy="12" r="2" />
        </svg>
      );
    case "mentor":
      return (
        <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      );
    case "letter":
      return (
        <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="m3 7 9 6 9-6" />
        </svg>
      );
  }
}

function CheckIcon() {
  return (
    <svg className="h-4 w-4 text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m5 12 4 4L19 7" />
    </svg>
  );
}

export default function Home() {
  const router = useRouter();
  const { isSignedIn, isLoaded } = useUser();
  const [activePreview, setActivePreview] = useState<PreviewTab>("match");

  const handleGetStarted = (path: string) => {
    if (!isLoaded) return;
    if (isSignedIn) {
      router.push(path);
      return;
    }
    router.push("/sign-in");
  };

  return (
    <main className="overflow-x-hidden bg-gray-950 text-white">
      <section className="relative border-b border-gray-800/70">
        <div className="hero-grid pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute left-1/2 top-[-120px] h-[420px] w-[420px] -translate-x-1/2 rounded-full bg-blue-500/20 blur-3xl" />
        <div className="pointer-events-none absolute right-[8%] top-24 h-40 w-40 rounded-full bg-cyan-400/10 blur-2xl animate-pulse-soft" />

        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 pb-16 pt-10 sm:px-6 md:px-8 md:pb-20 md:pt-16 lg:grid-cols-2 lg:gap-8 lg:pt-20">
          <div className="animate-fade-up">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              AI-powered placement practice
            </div>

            <h1 className="mt-5 max-w-2xl text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl">
              Prepare for placements
              <span className="block text-blue-400">with clarity, not chaos.</span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-7 text-gray-300 sm:text-lg">
              Practice interviews, analyze your resume, match JDs, and build a focused roadmap, all in one dark, clean workspace built for students.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              {isLoaded && isSignedIn ? (
                <button
                  type="button"
                  onClick={() => handleGetStarted("/interview/start")}
                  className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-900/30 transition hover:bg-blue-500 cursor-pointer"
                >
                  Start mock interview
                </button>
              ) : (
                <SignInButton mode="modal">
                  <button
                    type="button"
                    className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-900/30 transition hover:bg-blue-500 cursor-pointer"
                  >
                    Start free practice
                  </button>
                </SignInButton>
              )}

              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById("features");
                  el?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                className="inline-flex items-center justify-center rounded-xl border border-gray-700 bg-gray-900/70 px-6 py-3.5 text-sm font-semibold text-gray-200 transition hover:border-gray-500 hover:bg-gray-900 cursor-pointer"
              >
                See how it works
              </button>
            </div>

            <div className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-sm text-gray-400">
              {["Resume-grounded feedback", "DSA + HR + DBMS + OOPS", "Built for freshers"].map((item) => (
                <span key={item} className="inline-flex items-center gap-2">
                  <CheckIcon />
                  {item}
                </span>
              ))}
            </div>
          </div>

          <div className="relative animate-fade-up [animation-delay:120ms]">
            <div className="hero-ring relative mx-auto max-w-xl rounded-3xl border border-gray-800 bg-gray-900/70 p-4 shadow-2xl shadow-black/40 backdrop-blur-sm sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-3 border-b border-gray-800 pb-4">
                <div>
                  <p className="text-sm font-semibold text-white">Your preparation workspace</p>
                  <p className="text-xs text-gray-400">One place for practice, feedback and planning</p>
                </div>
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
                  Live preview
                </span>
              </div>

              <div className="mb-4 flex flex-wrap gap-2">
                {previewTabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActivePreview(tab.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                      activePreview === tab.id
                        ? "bg-blue-600 text-white"
                        : "border border-gray-700 bg-gray-950/60 text-gray-300 hover:border-gray-500"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {activePreview === "match" && (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-gray-800 bg-gray-950/70 p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-gray-400">Resume vs Job Description</p>
                        <p className="mt-1 text-lg font-semibold text-white">Full Stack Developer match</p>
                      </div>
                      <div className="text-right">
                        <p className="text-3xl font-bold text-emerald-400">78%</p>
                        <p className="text-[11px] text-gray-400">match score</p>
                      </div>
                    </div>
                    <div className="mt-4 h-2 overflow-hidden rounded-full bg-gray-800">
                      <div className="h-full w-[78%] rounded-full bg-gradient-to-r from-blue-500 to-emerald-400" />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl border border-gray-800 bg-gray-950/60 p-4">
                      <p className="text-xs font-semibold text-emerald-300">Matched strengths</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {["React", "Node.js", "MongoDB", "REST APIs"].map((skill) => (
                          <span key={skill} className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-[11px] text-emerald-200">
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-gray-800 bg-gray-950/60 p-4">
                      <p className="text-xs font-semibold text-amber-300">Missing keywords</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {["Docker", "TypeScript", "CI/CD"].map((skill) => (
                          <span key={skill} className="rounded-full border border-amber-500/20 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-200">
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-blue-500/20 bg-blue-500/5 p-4">
                    <p className="text-xs font-semibold text-blue-200">Next best action</p>
                    <p className="mt-1 text-sm text-gray-300">
                      Add 2 project bullets showing TypeScript + deployment impact, then run a mock interview for this role.
                    </p>
                  </div>
                </div>
              )}

              {activePreview === "interview" && (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-gray-800 bg-gray-950/70 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-xs font-medium uppercase tracking-wide text-gray-400">Mock interview feedback</p>
                      <span className="rounded-full bg-gray-800 px-2 py-1 text-[11px] text-gray-300">DBMS</span>
                    </div>
                    <p className="mt-3 text-sm font-medium text-white">&ldquo;Explain normalization and why it is used.&rdquo;</p>
                    <div className="mt-4 flex items-center gap-4">
                      <div>
                        <p className="text-2xl font-bold text-blue-300">7.5<span className="text-sm text-gray-500">/10</span></p>
                        <p className="text-[11px] text-gray-400">AI score</p>
                      </div>
                      <div className="h-10 w-px bg-gray-800" />
                      <p className="text-sm text-gray-300">Good definition. Add a real example (1NF to 3NF) for a stronger answer.</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl border border-gray-800 bg-gray-950/60 p-4">
                      <p className="text-xs font-semibold text-emerald-300">Strength</p>
                      <p className="mt-2 text-sm text-gray-300">Clear concept explanation and correct terminology.</p>
                    </div>
                    <div className="rounded-2xl border border-gray-800 bg-gray-950/60 p-4">
                      <p className="text-xs font-semibold text-amber-300">Improve</p>
                      <p className="mt-2 text-sm text-gray-300">Use a table example and mention trade-offs.</p>
                    </div>
                  </div>
                </div>
              )}

              {activePreview === "roadmap" && (
                <div className="space-y-3">
                  {[
                    { week: "Week 1", title: "DSA fundamentals + patterns", status: "In progress" },
                    { week: "Week 2", title: "Project + resume alignment", status: "Planned" },
                    { week: "Week 3", title: "Mock interviews + HR answers", status: "Planned" },
                  ].map((item, idx) => (
                    <div key={item.week} className="flex items-center gap-4 rounded-2xl border border-gray-800 bg-gray-950/60 p-4">
                      <div className={`flex h-9 w-9 items-center justify-center rounded-xl text-xs font-semibold ${idx === 0 ? "bg-blue-600/20 text-blue-300 border border-blue-500/30" : "bg-gray-800 text-gray-400 border border-gray-700"}`}>
                        {idx + 1}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-400">{item.week}</p>
                        <p className="truncate text-sm font-medium text-white">{item.title}</p>
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-[11px] ${idx === 0 ? "bg-blue-500/10 text-blue-200 border border-blue-500/20" : "bg-gray-800 text-gray-400 border border-gray-700"}`}>
                        {item.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pointer-events-none absolute -right-3 -top-3 hidden h-24 w-24 rounded-3xl border border-blue-400/20 bg-blue-500/10 blur-[1px] lg:block animate-float-slow" />
          </div>
        </div>
      </section>

      <section className="border-b border-gray-800/70 bg-gray-950/70">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-4 py-6 sm:px-6 md:grid-cols-4 md:px-8">
          {[
            { label: "Practice modes", value: "DSA + HR + Core" },
            { label: "Feedback", value: "Actionable & clear" },
            { label: "Resume tools", value: "ATS + JD match" },
            { label: "For", value: "Students & freshers" },
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl border border-gray-800/80 bg-gray-900/40 px-4 py-3">
              <p className="text-sm font-semibold text-white">{stat.value}</p>
              <p className="mt-1 text-xs text-gray-400">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 md:px-8 md:py-20">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold text-blue-300">Everything you need</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            One platform for the full placement prep loop
          </h2>
          <p className="mt-3 text-base leading-7 text-gray-400">
            From resume to interview feedback, each tool is designed to give you a clear next step.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {features.map((feature) => (
            <button
              key={feature.title}
              type="button"
              onClick={() => handleGetStarted(feature.path)}
              className="group rounded-2xl border border-gray-800 bg-gray-900/70 p-5 text-left transition duration-200 hover:-translate-y-0.5 hover:border-blue-500/40 hover:bg-gray-900 cursor-pointer"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-gray-700 bg-gray-950 text-blue-300 transition group-hover:border-blue-500/30 group-hover:text-blue-200">
                  <FeatureIcon icon={feature.icon} />
                </div>
                <span className="rounded-full border border-gray-700 bg-gray-950 px-2.5 py-1 text-[11px] font-medium text-gray-300">
                  {feature.badge}
                </span>
              </div>
              <h3 className="mt-4 text-lg font-semibold text-white">{feature.title}</h3>
              <p className="mt-2 text-sm leading-6 text-gray-400">{feature.description}</p>
              <div className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-blue-300">
                Open tool
                <svg className="h-4 w-4 transition group-hover:translate-x-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              </div>
            </button>
          ))}
        </div>
      </section>

      <section className="border-y border-gray-800/70 bg-gray-900/30">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 md:px-8 md:py-20">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-blue-300">Simple workflow</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">How it works</h2>
            <p className="mt-3 text-base leading-7 text-gray-400">
              A practical loop you can repeat every week before placements.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              { step: "01", title: "Add your context", desc: "Upload your resume and pick a target role or job description." },
              { step: "02", title: "Practice with AI", desc: "Run mock interviews and get scores, gaps, and practical feedback." },
              { step: "03", title: "Improve and track", desc: "Use the roadmap, history, and mentor chat to fix weak areas fast." },
            ].map((item) => (
              <div key={item.step} className="rounded-2xl border border-gray-800 bg-gray-950/50 p-6">
                <p className="text-sm font-semibold text-blue-300">{item.step}</p>
                <h3 className="mt-3 text-xl font-semibold text-white">{item.title}</h3>
                <p className="mt-2 text-sm leading-6 text-gray-400">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 md:px-8 md:py-20">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-3xl border border-gray-800 bg-gradient-to-br from-gray-900 to-gray-950 p-6 sm:p-8">
            <p className="text-sm font-semibold text-blue-300">Why students use it</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Built to feel like a real prep workspace
            </h2>
            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {[
                { title: "Clear feedback", desc: "See strengths, weaknesses and next steps instead of vague scores." },
                { title: "Grounded by your resume", desc: "JD matches and interview prompts can use your uploaded resume context." },
                { title: "Dark, focused UI", desc: "Comfortable for long practice sessions and easy to scan." },
                { title: "All-in-one flow", desc: "No switching between random tools for prep, resume and planning." },
              ].map((item) => (
                <div key={item.title} className="rounded-2xl border border-gray-800 bg-gray-900/60 p-4">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/10 ring-1 ring-emerald-500/20">
                      <CheckIcon />
                    </span>
                    <div>
                      <p className="font-medium text-white">{item.title}</p>
                      <p className="mt-1 text-sm leading-6 text-gray-400">{item.desc}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-blue-500/20 bg-blue-600/10 p-6 sm:p-8">
            <p className="text-sm font-semibold text-blue-200">Start today</p>
            <h3 className="mt-2 text-2xl font-bold text-white">Make your next practice session count.</h3>
            <p className="mt-3 text-sm leading-6 text-blue-100/80">
              Pick one role, run one mock interview, and get one clear improvement plan.
            </p>
            <div className="mt-6 space-y-3">
              {["Mock interview with AI evaluation", "Resume + JD gap analysis", "Personalized roadmap and mentor chat"].map((item) => (
                <div key={item} className="flex items-center gap-2 text-sm text-gray-200">
                  <CheckIcon />
                  {item}
                </div>
              ))}
            </div>
            <div className="mt-8">
              {isLoaded && isSignedIn ? (
                <button
                  type="button"
                  onClick={() => handleGetStarted("/interview/start")}
                  className="w-full rounded-xl bg-white px-5 py-3 text-sm font-semibold text-gray-950 transition hover:bg-gray-100 cursor-pointer"
                >
                  Go to interview setup
                </button>
              ) : (
                <SignInButton mode="modal">
                  <button
                    type="button"
                    className="w-full rounded-xl bg-white px-5 py-3 text-sm font-semibold text-gray-950 transition hover:bg-gray-100 cursor-pointer"
                  >
                    Create free account
                  </button>
                </SignInButton>
              )}
              <p className="mt-3 text-center text-xs text-blue-100/70">No credit card. Built for practice.</p>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-gray-800/80 px-4 py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold text-white">PlacementPrep <span className="text-blue-400">AI</span></p>
            <p className="mt-1 text-xs text-gray-500">Practice smarter. Interview better.</p>
          </div>
          <p className="text-xs text-gray-500">© {new Date().getFullYear()} PlacementPrep AI</p>
        </div>
      </footer>
    </main>
  );
}

