"use client";

import { useState } from "react";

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

  const generateCoverLetter = async () => {
    if (!name.trim() || !company.trim() || !role.trim()) {
      alert("Please fill Name, Company, and Role.");
      return;
    }
    setLoading(true);
    setCoverLetter("");
    try {
      const res = await fetch("/api/cover-letter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, company, role, skills, experience, tone, jobDescription: jd }),
      });
      const data = await res.json();
      if (!res.ok) { alert(data.error || "Failed to generate cover letter."); return; }
      setCoverLetter(data.coverLetter || "");
    } catch (err) {
      console.error("Cover letter generation error:", err);
      alert("Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = async () => {
    if (!coverLetter) return;
    await navigator.clipboard.writeText(coverLetter);
    alert("Cover letter copied!");
  };

  const clearAll = () => { setName(""); setCompany(""); setRole("Full Stack Developer"); setSkills(""); setExperience(""); setTone("Professional"); setJd(""); setCoverLetter(""); };

  return (
    <main className="min-h-screen px-4 py-8 sm:px-6 md:px-8 md:py-10">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">AI writing tool</div>
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Cover Letter Generator</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-400 sm:text-base">Generate a tailored cover letter from your role, skills, and job description.</p>
          </div>
          <button type="button" onClick={clearAll} className="inline-flex items-center justify-center rounded-xl border border-gray-700 bg-gray-900 px-4 py-2.5 text-sm font-medium text-gray-200 transition hover:border-red-500/50 hover:text-red-300 cursor-pointer">Clear form</button>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 sm:p-6 shadow-xl shadow-black/20">
            <div className="mb-5">
              <h2 className="text-lg font-semibold text-white">Application details</h2>
              <p className="text-sm text-gray-400">Fill in the basics. More detail gives a better letter.</p>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-gray-300">Your name <span className="text-red-400">*</span></span>
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Priya Sharma" className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white placeholder:text-gray-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-gray-300">Company name <span className="text-red-400">*</span></span>
                  <input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Google" className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white placeholder:text-gray-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-gray-300">Target role <span className="text-red-400">*</span></span>
                  <select value={role} onChange={(e) => setRole(e.target.value)} className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30">
                    {roles.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-gray-300">Tone</span>
                  <select value={tone} onChange={(e) => setTone(e.target.value)} className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30">
                    <option value="Professional">Professional</option>
                    <option value="Confident">Confident</option>
                    <option value="Friendly">Friendly</option>
                    <option value="Formal">Formal</option>
                  </select>
                </label>
              </div>

              <label className="block">
                <span className="mb-2 block text-sm font-medium text-gray-300">Your key skills</span>
                <input value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="React, Node.js, MongoDB, DSA..." className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white placeholder:text-gray-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
              </label>

              <label className="block">
                <span className="mb-2 block text-sm font-medium text-gray-300">Experience / projects <span className="font-normal text-gray-500">(optional)</span></span>
                <textarea value={experience} onChange={(e) => setExperience(e.target.value)} placeholder="Briefly describe internships, projects, or achievements..." className="h-28 w-full resize-none rounded-xl border border-gray-700 bg-gray-950/70 p-4 text-sm leading-6 text-white placeholder:text-gray-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
              </label>

              <label className="block">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <span className="block text-sm font-medium text-gray-300">Job description <span className="font-normal text-gray-500">(optional)</span></span>
                  <span className="text-xs text-gray-500">{jd.length}/3000</span>
                </div>
                <textarea value={jd} onChange={(e) => setJd(e.target.value)} maxLength={3000} placeholder="Paste the job description for a more tailored letter..." className="h-32 w-full resize-none rounded-xl border border-gray-700 bg-gray-950/70 p-4 text-sm leading-6 text-white placeholder:text-gray-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
              </label>

              <button type="button" onClick={generateCoverLetter} disabled={loading} className="w-full rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer">
                {loading ? "Generating cover letter..." : "Generate cover letter"}
              </button>
            </div>
          </section>

          <section className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 sm:p-6 shadow-xl shadow-black/20">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-white">Generated cover letter</h2>
                <p className="text-sm text-gray-400">Review and edit before sending.</p>
              </div>
              {coverLetter && (
                <button type="button" onClick={copyToClipboard} className="rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-xs font-medium text-gray-200 transition hover:bg-gray-700 cursor-pointer">Copy</button>
              )}
            </div>

            {coverLetter ? (
              <div className="rounded-xl border border-gray-800 bg-gray-950/60 p-5">
                <pre className="whitespace-pre-wrap font-sans text-sm leading-7 text-gray-200">{coverLetter}</pre>
              </div>
            ) : (
              <div className="flex min-h-[420px] flex-col items-center justify-center rounded-xl border border-dashed border-gray-800 bg-gray-950/40 px-6 text-center">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-gray-800 text-gray-400">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8"/></svg>
                </div>
                <p className="text-sm font-medium text-gray-300">Your cover letter will appear here</p>
                <p className="mt-2 max-w-sm text-sm leading-6 text-gray-500">Fill in the details on the left and generate a tailored draft.</p>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
