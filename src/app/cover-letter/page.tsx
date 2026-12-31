"use client";

import { useState } from "react";
import { PageShell } from "@/components/ui/PageShell";

const roles = [
  "Software Developer", "Frontend Developer", "Backend Developer", "Full Stack Developer",
  "Data Analyst", "DevOps Engineer", "ML Engineer", "UI/UX Designer",
];

export default function CoverLetterPage() {
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("Full Stack Developer");
  const [skills, setSkills] = useState("");
  const [experience, setExperience] = useState("");
  const [tone, setTone] = useState("Professional");
  const [jd, setJd] = useState("");
  const [coverLetter, setCoverLetter] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const generateCoverLetter = async () => {
    if (!name.trim() || !company.trim() || !role.trim()) {
      setError("Please fill in Name, Company, and Role.");
      return;
    }
    setLoading(true);
    setCoverLetter("");
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/cover-letter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, company, role, skills, experience, tone, jobDescription: jd }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to generate cover letter.");
        return;
      }
      setCoverLetter(data.coverLetter || "");
      setNotice("Cover letter generated. You can edit and copy it.");
    } catch (err) {
      console.error("Cover letter generation failed:", err);
      setError("Something went wrong while generating the cover letter.");
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = async () => {
    if (!coverLetter) return;
    try {
      await navigator.clipboard.writeText(coverLetter);
      setNotice("Cover letter copied to clipboard.");
    } catch {
      setError("Could not copy. Please copy manually.");
    }
  };

  const resetForm = () => {
    setName(""); setCompany(""); setRole("Full Stack Developer");
    setSkills(""); setExperience(""); setTone("Professional"); setJd(""); setCoverLetter("");
    setError(null); setNotice(null);
  };

  return (
    <PageShell maxWidth="5xl">
      <div className="space-y-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">Application writing</div>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">AI Cover Letter Generator</h1>
          <p className="max-w-3xl text-sm leading-6 text-gray-400 sm:text-base">Generate a tailored, professional cover letter for your target role and company.</p>
        </div>

        <section className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 shadow-xl shadow-black/20 sm:p-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-gray-300">Your name <span className="text-red-400">*</span></span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Satyam Pandey" autoComplete="name" className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white placeholder:text-gray-500 transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-gray-300">Company name <span className="text-red-400">*</span></span>
              <input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Google" autoComplete="organization" className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white placeholder:text-gray-500 transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-gray-300">Target role <span className="text-red-400">*</span></span>
              <select value={role} onChange={(e) => setRole(e.target.value)} className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30">
                {roles.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-gray-300">Tone</span>
              <select value={tone} onChange={(e) => setTone(e.target.value)} className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30">
                <option>Professional</option>
                <option>Confident</option>
                <option>Friendly</option>
                <option>Formal</option>
              </select>
            </label>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4">
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-gray-300">Key skills</span>
              <input value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="e.g. React, Node.js, MongoDB, DSA" className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white placeholder:text-gray-500 transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-gray-300">Experience / projects summary</span>
              <textarea value={experience} onChange={(e) => setExperience(e.target.value)} rows={4} placeholder="Briefly describe your projects, internships, or achievements..." className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white placeholder:text-gray-500 transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-gray-300">Job description <span className="font-normal text-gray-500">(optional, improves relevance)</span></span>
              <textarea value={jd} onChange={(e) => setJd(e.target.value)} rows={5} placeholder="Paste the job description here..." className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white placeholder:text-gray-500 transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
            </label>
          </div>

          {error && <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</div>}
          {notice && !error && <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">{notice}</div>}

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <button type="button" onClick={generateCoverLetter} disabled={loading} className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer">
              {loading ? "Generating..." : "Generate cover letter"}
            </button>
            <button type="button" onClick={resetForm} className="inline-flex items-center justify-center rounded-xl border border-gray-700 bg-gray-900 px-6 py-3 text-sm font-semibold text-gray-200 transition hover:bg-gray-800 cursor-pointer">
              Reset
            </button>
          </div>
        </section>

        {coverLetter && (
          <section className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 shadow-xl shadow-black/20 sm:p-6">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-xl font-semibold text-white">Generated cover letter</h2>
                <p className="mt-1 text-sm text-gray-400">Review, edit if needed, then copy.</p>
              </div>
              <button type="button" onClick={copyToClipboard} className="inline-flex items-center justify-center rounded-xl border border-gray-700 bg-gray-800 px-4 py-2.5 text-sm font-semibold text-gray-100 transition hover:bg-gray-700 cursor-pointer">
                Copy
              </button>
            </div>
            <div className="rounded-xl border border-gray-800 bg-gray-950/50 p-4 sm:p-5">
              <pre className="whitespace-pre-wrap font-sans text-sm leading-7 text-gray-200">{coverLetter}</pre>
            </div>
          </section>
        )}
      </div>
    </PageShell>
  );
}
