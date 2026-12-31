"use client";

import { uploadFileToS3 } from "@/lib/upload-to-s3";
import { useState } from "react";
import { PageShell } from "@/components/ui/PageShell";

const targetRoles = [
  "Full Stack Developer",
  "Frontend Developer",
  "Backend Developer",
  "SDE Intern",
  "MERN Stack Developer",
  "Data Analyst",
  "AI/ML Intern",
];

type ResumeAnalysisResult = {
  score?: number;
  ats_score?: number;
  skills_match?: number;
  keyword_match?: number;
  strengths?: string[];
  weaknesses?: string[];
  missing_skills?: string[];
  suggestions?: string;
  recommended_roadmap?: string[];
};

type ResumeJdMatchResult = {
  match_score?: number;
  ats_score?: number;
  skills_match?: number;
  keyword_match?: number;
  matched_keywords?: string[];
  missing_keywords?: string[];
  strengths?: string[];
  gaps?: string[];
  suggested_bullets?: string[];
  interview_questions?: string[];
  summary?: string;
  source?: string;
  retrieval?: {
    resumeChunksTotal?: number;
    jdChunksTotal?: number;
    resumeChunksUsed?: number;
    jdChunksUsed?: number;
    method?: string;
    vectorStore?: string;
    embeddingProvider?: string;
    vectorChunksStored?: number;
  };
};

export default function ResumePage() {
  const [resumeText, setResumeText] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [targetRole, setTargetRole] = useState("Full Stack Developer");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ResumeAnalysisResult | null>(null);
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchResult, setMatchResult] = useState<ResumeJdMatchResult | null>(null);
  const [fileName, setFileName] = useState("");
  const [fileSize, setFileSize] = useState("");
  const [fileLoading, setFileLoading] = useState(false);
  const [resumeS3Key, setResumeS3Key] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const setErrorMsg = (msg: string) => { setError(msg); setNotice(null); };
  const setNoticeMsg = (msg: string) => { setNotice(msg); setError(null); };

  const handleFileUpload = async (file: File | null) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { setErrorMsg("File is too large. Please upload a PDF/TXT under 5 MB."); return; }
    setFileLoading(true);
    setFileName(file.name);
    setFileSize(`${(file.size / 1024).toFixed(1)} KB`);
    setError(null);

    try {
      const key = await uploadFileToS3(file);
      setResumeS3Key(key);
    } catch (err) {
      console.error("Storage upload failed:", err);
      setErrorMsg("Resume file could not be uploaded to storage. You can still paste text manually.");
    }

    try {
      const lowerName = file.name.toLowerCase();
      if (lowerName.endsWith(".txt")) {
        const text = await file.text();
        setResumeText(text);
      } else if (lowerName.endsWith(".pdf")) {
        const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.mjs";
        const arrayBuffer = await file.arrayBuffer();
        const typedArray = new Uint8Array(arrayBuffer);
        const pdf = await pdfjsLib.getDocument({ data: typedArray }).promise;
        let fullText = "";
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          const strings = content.items.map((item) => ("str" in item ? item.str : ""));
          fullText += strings.join(" ") + "\n";
        }
        if (!fullText.trim()) {
          setErrorMsg("No readable text found in this PDF. Please paste resume text manually.");
          return;
        }
        setResumeText(fullText);
      } else {
        setErrorMsg("Only PDF or TXT files are supported.");
      }
    } catch (err) {
      console.error("File parsing error:", err);
      setErrorMsg("Failed to read file. Please try another PDF or paste resume text manually.");
    } finally {
      setFileLoading(false);
    }
  };

  const analyzeResume = async () => {
    if (!resumeText.trim()) { setErrorMsg("Please upload or paste your resume."); return; }
    setLoading(true);
    setResult(null);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/resume/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeText, targetRole, jobDescription, resumeS3Key }),
      });
      const text = await res.text();
      if (!res.ok) {
        console.error("Resume API error:", text);
        setErrorMsg("Resume analysis failed. Please try again.");
        return;
      }
      try {
        setResult(JSON.parse(text) as ResumeAnalysisResult);
        setNoticeMsg("Resume analysis complete.");
      } catch {
        console.error("Invalid JSON response:", text);
        setErrorMsg("Invalid response from server.");
      }
    } catch (err) {
      console.error("Resume analyze error:", err);
      setErrorMsg("Something went wrong while analyzing resume.");
    } finally {
      setLoading(false);
    }
  };

  const matchResumeWithJd = async () => {
    if (!resumeText.trim()) { setErrorMsg("Please upload or paste your resume."); return; }
    if (!jobDescription.trim()) { setErrorMsg("Please paste a Job Description to run JD matching."); return; }
    setMatchLoading(true);
    setMatchResult(null);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/resume/match-jd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeText, targetRole, jobDescription, resumeS3Key }),
      });
      const text = await res.text();
      if (!res.ok) {
        console.error("Resume JD match API error:", text);
        setErrorMsg("JD match failed. Please try again.");
        return;
      }
      setMatchResult(JSON.parse(text) as ResumeJdMatchResult);
      setNoticeMsg("JD match complete.");
    } catch (err) {
      console.error("Resume JD match error:", err);
      setErrorMsg("Something went wrong while matching resume with JD.");
    } finally {
      setMatchLoading(false);
    }
  };

  const clearAll = () => {
    setResumeText(""); setJobDescription(""); setTargetRole("Full Stack Developer");
    setFileName(""); setFileSize(""); setResumeS3Key(""); setResult(null); setMatchResult(null);
    setError(null); setNotice(null);
  };

  const copyResumeText = async () => {
    if (!resumeText.trim()) return;
    await navigator.clipboard.writeText(resumeText);
    setNoticeMsg("Resume text copied.");
  };

  const buildReportText = () => {
    if (!result) return "";
    return `Resume Analysis Report\n\nTarget Role: ${targetRole}\n\nOverall Score: ${result.score ?? 0}/10\nATS Match Score: ${result.ats_score ?? 0}%\nSkills Match: ${result.skills_match ?? 0}%\nKeyword Match: ${result.keyword_match ?? 0}%\n\nStrengths:\n${Array.isArray(result.strengths) && result.strengths.length ? result.strengths.map((i) => `- ${i}`).join("\n") : "N/A"}\n\nWeaknesses:\n${Array.isArray(result.weaknesses) && result.weaknesses.length ? result.weaknesses.map((i) => `- ${i}`).join("\n") : "N/A"}\n\nMissing Skills:\n${Array.isArray(result.missing_skills) && result.missing_skills.length ? result.missing_skills.map((i) => `- ${i}`).join("\n") : "N/A"}\n\nImprovement Suggestions:\n${result.suggestions || "N/A"}\n\nRecommended Roadmap:\n${Array.isArray(result.recommended_roadmap) && result.recommended_roadmap.length ? result.recommended_roadmap.map((i) => `- ${i}`).join("\n") : "N/A"}`;
  };

  const copyResults = async () => {
    if (!result) { setErrorMsg("Please analyze resume first."); return; }
    await navigator.clipboard.writeText(buildReportText());
    setNoticeMsg("Results copied.");
  };

  const downloadReportPDF = () => {
    if (!result) { setErrorMsg("Please analyze resume first."); return; }
    const reportText = buildReportText();
    const printWindow = window.open("", "_blank");
    if (!printWindow) { setErrorMsg("Popup blocked. Please allow popups to download report."); return; }
    printWindow.document.write(`<html><head><title>Resume Analysis Report</title><style>body{font-family:Arial,sans-serif;padding:32px;color:#111827;line-height:1.6;background:#fff}h1{color:#2563eb;margin-bottom:8px}.subtitle{color:#6b7280;margin-bottom:24px}.card{border:1px solid #e5e7eb;border-radius:12px;padding:20px;margin-bottom:16px;background:#f9fafb}pre{white-space:pre-wrap;font-family:Arial,sans-serif;font-size:14px}</style></head><body><h1>Resume Analysis Report</h1><p class="subtitle">Generated by PlacementPrep AI</p><div class="card"><pre>${escapeHtml(reportText)}</pre></div><script>window.onload=function(){window.print();}</script></body></html>`);
    printWindow.document.close();
  };

  const shareResults = async () => {
    if (!result) { setErrorMsg("Please analyze resume first."); return; }
    const reportText = buildReportText();
    try {
      if (navigator.share) { await navigator.share({ title: "Resume Analysis Report", text: reportText }); }
      else { await navigator.clipboard.writeText(reportText); setNoticeMsg("Sharing is not supported in this browser. Results copied instead."); }
    } catch (err) {
      console.error("Share error:", err);
      await navigator.clipboard.writeText(reportText);
      setNoticeMsg("Unable to share directly. Results copied instead.");
    }
  };

  const loadingSkeleton = (
    <div className="space-y-3 animate-pulse">
      <div className="h-4 rounded bg-gray-800 w-2/3" />
      <div className="h-4 rounded bg-gray-800 w-full" />
      <div className="h-4 rounded bg-gray-800 w-5/6" />
    </div>
  );

  return (
    <PageShell maxWidth="7xl">
      <div className="space-y-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300 mb-4">AI-powered resume feedback</div>
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Resume Analyzer</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-400 sm:text-base">Upload your resume, paste a job description, and get ATS-style analysis plus a grounded JD match.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a href="/resume/history" className="inline-flex items-center justify-center rounded-xl border border-gray-700 bg-gray-900 px-4 py-2.5 text-sm font-semibold text-gray-200 transition hover:bg-gray-800">Resume history</a>
            <button type="button" onClick={clearAll} className="inline-flex items-center justify-center rounded-xl border border-gray-700 px-4 py-2.5 text-sm font-semibold text-gray-300 transition hover:border-red-500/60 hover:text-red-300 cursor-pointer">Clear all</button>
          </div>
        </div>

        {(error || notice) && (
          <div className={`rounded-xl border px-4 py-3 text-sm ${error ? "border-red-500/30 bg-red-500/10 text-red-200" : "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"}`} role="status">{error || notice}</div>
        )}

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <section className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 shadow-xl shadow-black/20">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600/15 text-sm font-semibold text-blue-300">1</span>
              <div><h2 className="font-semibold text-white">Upload resume</h2><p className="text-xs text-gray-500">PDF or TXT, max 5 MB</p></div>
            </div>
            <label className="group flex h-44 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-700 bg-gray-950/40 px-4 text-center transition hover:border-blue-500/70 hover:bg-gray-950/70">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-gray-800 text-gray-300 group-hover:text-blue-300">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7z"/><path d="M14 2v5h5"/><path d="M12 18v-6"/><path d="m9 15 3-3 3 3"/></svg>
              </div>
              <p className="text-sm font-medium text-gray-200">{fileName || "Click to upload your resume"}</p>
              <p className="mt-1 text-xs text-gray-500">{fileLoading ? "Reading file..." : fileName ? fileSize : "We’ll extract the text automatically"}</p>
              <input type="file" accept=".pdf,.txt,application/pdf,text/plain" className="hidden" onChange={(e) => handleFileUpload(e.target.files?.[0] || null)} />
            </label>
            <div className="mt-4 flex items-center gap-2 text-xs text-gray-500">
              <span className={`inline-block h-2 w-2 rounded-full ${fileLoading ? "bg-yellow-400" : fileName ? "bg-green-400" : "bg-gray-600"}`} />
              {fileLoading ? "Reading file..." : fileName ? `Loaded: ${fileName}` : "No file uploaded yet"}
            </div>
          </section>

          <section className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 shadow-xl shadow-black/20">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600/15 text-sm font-semibold text-blue-300">2</span>
              <div><h2 className="font-semibold text-white">Target role</h2><p className="text-xs text-gray-500">Choose the role you’re applying for</p></div>
            </div>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-gray-300">Role</span>
              <select value={targetRole} onChange={(e) => setTargetRole(e.target.value)} className="w-full rounded-xl border border-gray-700 bg-gray-950/70 px-4 py-3 text-sm text-white transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30">
                {targetRoles.map((role) => <option key={role} value={role}>{role}</option>)}
              </select>
            </label>
            <div className="mt-5 rounded-xl border border-gray-800 bg-gray-950/50 p-4">
              <p className="text-sm font-medium text-gray-200">What you’ll get</p>
              <ul className="mt-3 space-y-2 text-sm text-gray-400">
                {["ATS-style score and skill match","Missing skills and weaknesses","Practical improvement suggestions","Grounded JD match (when JD is provided)"].map((item) => (
                  <li key={item} className="flex gap-2"><span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" /><span>{item}</span></li>
                ))}
              </ul>
            </div>
          </section>

          <section className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 shadow-xl shadow-black/20">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600/15 text-sm font-semibold text-blue-300">3</span>
              <div><h2 className="font-semibold text-white">Job description</h2><p className="text-xs text-gray-500">Optional, but needed for JD match</p></div>
            </div>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-gray-300">Paste JD</span>
              <textarea value={jobDescription} onChange={(e) => setJobDescription(e.target.value)} rows={9} placeholder="Paste the job description here..." className="w-full rounded-xl border border-gray-700 bg-gray-950/70 p-4 text-sm leading-6 text-gray-100 placeholder:text-gray-500 transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
            </label>
            <p className="mt-2 text-xs text-gray-500">Tip: include responsibilities and required skills for a better match.</p>
          </section>
        </div>

        <section className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 shadow-xl shadow-black/20">
          <div className="mb-4 flex items-center justify-between gap-4">
            <div><h2 className="text-lg font-semibold text-white">Resume text</h2><p className="text-sm text-gray-400">Review or paste your resume content here.</p></div>
            <button type="button" onClick={copyResumeText} disabled={!resumeText.trim()} className="inline-flex items-center justify-center rounded-xl border border-gray-700 bg-gray-800 px-4 py-2.5 text-sm font-medium text-gray-100 transition hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer">Copy text</button>
          </div>
          <textarea value={resumeText} onChange={(e) => setResumeText(e.target.value)} placeholder="Paste your resume text here..." rows={12} className="w-full rounded-xl border border-gray-700 bg-gray-950/70 p-4 text-sm leading-6 text-gray-100 placeholder:text-gray-500 transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <button type="button" onClick={analyzeResume} disabled={loading || fileLoading || !resumeText.trim()} className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer">{loading ? "Analyzing resume..." : "Analyze resume"}</button>
            <button type="button" onClick={matchResumeWithJd} disabled={matchLoading || fileLoading || !resumeText.trim() || !jobDescription.trim()} className="inline-flex items-center justify-center rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer">{matchLoading ? "Matching with JD..." : "Match with JD"}</button>
          </div>
          {!resumeText.trim() && <p className="mt-3 text-xs text-gray-500">Add resume text to enable analysis.</p>}
        </section>

        {result && (
          <section className="space-y-5 rounded-2xl border border-gray-800 bg-gray-900/80 p-5 shadow-xl shadow-black/20 sm:p-6">
            <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-sm font-medium text-blue-300">Analysis result</p>
                <h2 className="mt-1 text-2xl font-bold text-white">Resume analysis report</h2>
                <p className="mt-1 text-sm text-gray-400">Target role: <span className="text-gray-200">{targetRole}</span></p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              <ScoreCard title="Overall score" value={`${result.score ?? 0}/10`} subtitle="Resume quality score" color="text-white" />
              <ScoreCard title="ATS match" value={`${result.ats_score ?? 0}%`} subtitle="ATS compatibility" color="text-green-400" />
              <ScoreCard title="Skills match" value={`${result.skills_match ?? 0}%`} subtitle="Role alignment" color="text-blue-400" />
              <ScoreCard title="Keyword match" value={`${result.keyword_match ?? 0}%`} subtitle="JD keyword coverage" color="text-purple-400" />
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
              <FeedbackCard title="Strengths" items={result.strengths} tone="green" />
              <FeedbackCard title="Weaknesses" items={result.weaknesses} tone="red" />
              <FeedbackCard title="Missing skills" items={result.missing_skills} tone="yellow" />
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <div className="rounded-2xl border border-gray-800 bg-gray-950/60 p-5">
                <h3 className="text-base font-semibold text-white">Improvement suggestions</h3>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-gray-300">{result.suggestions || "No suggestions available."}</p>
              </div>
              <div className="rounded-2xl border border-gray-800 bg-gray-950/60 p-5">
                <h3 className="text-base font-semibold text-white">Recommended roadmap</h3>
                <ul className="mt-3 space-y-2 text-sm text-gray-300">
                  {Array.isArray(result.recommended_roadmap) && result.recommended_roadmap.length > 0 ? result.recommended_roadmap.map((item, index) => (
                    <li key={index} className="flex gap-2"><span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" /><span>{item}</span></li>
                  )) : <li className="text-gray-500">No roadmap available.</li>}
                </ul>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <button type="button" onClick={downloadReportPDF} className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500 cursor-pointer">Download report PDF</button>
              <button type="button" onClick={copyResults} className="rounded-xl border border-blue-500/50 px-5 py-2.5 text-sm font-medium text-blue-300 transition hover:bg-blue-500/10 cursor-pointer">Copy results</button>
              <button type="button" onClick={shareResults} className="rounded-xl border border-gray-700 px-5 py-2.5 text-sm font-medium text-gray-200 transition hover:bg-gray-800 cursor-pointer">Share results</button>
            </div>
          </section>
        )}

        {matchLoading && (
          <section className="rounded-2xl border border-violet-500/20 bg-gray-900/80 p-6 shadow-xl shadow-black/20">
            <p className="mb-4 text-sm font-medium text-violet-300">Matching resume with JD...</p>
            {loadingSkeleton}
          </section>
        )}

        {matchResult && (
          <section className="space-y-5 rounded-2xl border border-violet-500/20 bg-gray-900/80 p-5 shadow-xl shadow-black/20 sm:p-6">
            <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-sm font-medium text-violet-300">JD match report</p>
                <h2 className="mt-1 text-2xl font-bold text-white">Resume vs Job Description</h2>
                <p className="mt-1 text-sm text-gray-400">Target role: <span className="text-gray-200">{targetRole}</span>{matchResult.source && <span className="text-gray-500"> • {matchResult.source}</span>}</p>
              </div>
              {matchResult.retrieval && (
                <div className="max-w-2xl rounded-xl border border-gray-800 bg-gray-950/50 px-3 py-2 text-[11px] leading-5 text-gray-400">
                  RAG: {matchResult.retrieval.resumeChunksUsed ?? 0}/{matchResult.retrieval.resumeChunksTotal ?? 0} resume chunks + {matchResult.retrieval.jdChunksUsed ?? 0}/{matchResult.retrieval.jdChunksTotal ?? 0} JD chunks
                  {matchResult.retrieval.method ? ` • ${matchResult.retrieval.method}` : ""}
                  {matchResult.retrieval.embeddingProvider ? ` • ${matchResult.retrieval.embeddingProvider}` : ""}
                  {typeof matchResult.retrieval.vectorChunksStored === "number" ? ` • vectors: ${matchResult.retrieval.vectorChunksStored}` : ""}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              <ScoreCard title="Match score" value={`${matchResult.match_score ?? 0}%`} subtitle="Overall JD fit" color="text-violet-300" />
              <ScoreCard title="ATS match" value={`${matchResult.ats_score ?? 0}%`} subtitle="ATS keyword fit" color="text-green-400" />
              <ScoreCard title="Skills match" value={`${matchResult.skills_match ?? 0}%`} subtitle="Skill overlap" color="text-blue-400" />
              <ScoreCard title="Keyword match" value={`${matchResult.keyword_match ?? 0}%`} subtitle="Keyword coverage" color="text-purple-400" />
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <div className="rounded-2xl border border-gray-800 bg-gray-950/60 p-5">
                <h3 className="text-base font-semibold text-white">Matched keywords</h3>
                <div className="mt-3 flex flex-wrap gap-2">{(matchResult.matched_keywords || []).length ? (matchResult.matched_keywords || []).map((kw) => <span key={kw} className="rounded-full border border-green-500/20 bg-green-500/10 px-2.5 py-1 text-[11px] text-green-200">{kw}</span>) : <p className="text-sm text-gray-500">No matched keywords found.</p>}</div>
              </div>
              <div className="rounded-2xl border border-gray-800 bg-gray-950/60 p-5">
                <h3 className="text-base font-semibold text-white">Missing keywords</h3>
                <div className="mt-3 flex flex-wrap gap-2">{(matchResult.missing_keywords || []).length ? (matchResult.missing_keywords || []).map((kw) => <span key={kw} className="rounded-full border border-amber-500/20 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-200">{kw}</span>) : <p className="text-sm text-gray-500">No major missing keywords detected.</p>}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <FeedbackCard title="JD strengths" items={matchResult.strengths} tone="green" />
              <FeedbackCard title="Gaps to fix" items={matchResult.gaps} tone="red" />
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <div className="rounded-2xl border border-gray-800 bg-gray-950/60 p-5">
                <h3 className="text-base font-semibold text-white">Suggested resume bullets</h3>
                <ul className="mt-3 space-y-2 text-sm text-gray-300">{(matchResult.suggested_bullets || []).length ? (matchResult.suggested_bullets || []).map((item, i) => <li key={i} className="flex gap-2"><span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-400" /><span>{item}</span></li>) : <li className="text-gray-500">No suggestions available.</li>}</ul>
              </div>
              <div className="rounded-2xl border border-gray-800 bg-gray-950/60 p-5">
                <h3 className="text-base font-semibold text-white">Likely interview questions</h3>
                <ul className="mt-3 space-y-2 text-sm text-gray-300">{(matchResult.interview_questions || []).length ? (matchResult.interview_questions || []).map((item, i) => <li key={i} className="flex gap-2"><span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" /><span>{item}</span></li>) : <li className="text-gray-500">No questions generated.</li>}</ul>
              </div>
            </div>

            <div className="rounded-2xl border border-violet-500/20 bg-violet-500/5 p-5">
              <h3 className="text-base font-semibold text-violet-200">Match summary</h3>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-gray-200">{matchResult.summary || "No summary available."}</p>
            </div>
          </section>
        )}
      </div>
    </PageShell>
  );
}

function ScoreCard({ title, value, subtitle, color }: { title: string; value: string; subtitle: string; color: string; }) {
  return (
    <div className="rounded-2xl border border-gray-800 bg-gray-950/60 p-5">
      <p className="text-sm text-gray-400">{title}</p>
      <p className={`mt-3 text-3xl font-bold ${color}`}>{value}</p>
      <p className="mt-2 text-xs text-gray-500">{subtitle}</p>
    </div>
  );
}

function FeedbackCard({ title, items, tone }: { title: string; items?: string[]; tone: "green" | "red" | "yellow"; }) {
  const toneMap = { green: { border: "border-green-500/20", title: "text-green-400", dot: "bg-green-400" }, red: { border: "border-red-500/20", title: "text-red-400", dot: "bg-red-400" }, yellow: { border: "border-yellow-500/20", title: "text-yellow-400", dot: "bg-yellow-400" } } as const;
  const colors = toneMap[tone];
  return (
    <div className={`rounded-2xl border ${colors.border} bg-gray-950/60 p-5`}>
      <h3 className={`text-base font-semibold ${colors.title}`}>{title}</h3>
      <ul className="mt-3 space-y-2 text-sm text-gray-300">
        {Array.isArray(items) && items.length > 0 ? items.map((item, index) => (
          <li key={index} className="flex gap-2"><span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${colors.dot}`} /><span>{item}</span></li>
        )) : <li className="text-gray-500">No data available.</li>}
      </ul>
    </div>
  );
}

function escapeHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}


