"use client";
import { uploadFileToS3 } from "@/lib/upload-to-s3";
import { useState } from "react";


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

  const [fileName, setFileName] = useState("");
  const [fileSize, setFileSize] = useState("");

  const [result, setResult] = useState<ResumeAnalysisResult | null>(null);
  const [matchResult, setMatchResult] = useState<ResumeJdMatchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [matchLoading, setMatchLoading] = useState(false);
  const [fileLoading, setFileLoading] = useState(false);
  const [uploadingToS3, setUploadingToS3] = useState(false);
  const [resumeS3Key, setResumeS3Key] = useState("");

  const formatFileSize = (size: number) => {
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  };

  const escapeHtml = (text: string) => {
    return text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];

    if (!file) return;

    try {
      setUploadingToS3(true);

      const s3Key = await uploadFileToS3(file);

      setResumeS3Key(s3Key);
      console.log("Resume uploaded to storage:", s3Key);
    } catch (error) {
      console.error("Storage upload failed:", error);
      alert(
        error instanceof Error
          ? `Resume upload failed: ${error.message}`
          : "Resume file upload failed."
      );
    } finally {
      setUploadingToS3(false);
    }

    setFileLoading(true);
    setResult(null);
    setFileName(file.name);
    setFileSize(formatFileSize(file.size));

    try {
      if (file.type === "text/plain") {
        const text = await file.text();
        setResumeText(text);
      } else if (file.type === "application/pdf") {
        const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");

        pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.mjs";

        const arrayBuffer = await file.arrayBuffer();
        const typedArray = new Uint8Array(arrayBuffer);

        const pdf = await pdfjsLib.getDocument({
          data: typedArray,
        }).promise;

        let fullText = "";

        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();

          const strings = content.items.map((item) =>
            "str" in item ? item.str : ""
          );
          fullText += strings.join(" ") + "\n";
        }

        if (!fullText.trim()) {
          alert(
            "No readable text found in this PDF. Please paste resume text manually."
          );
          return;
        }

        setResumeText(fullText);
      } else {
        alert("Only PDF or TXT files are supported.");
      }
    } catch (error) {
      console.error("File parsing error:", error);
      alert(
        "Failed to read file. Please try another PDF or paste resume text manually."
      );
    } finally {
      setFileLoading(false);
    }
  };

  const analyzeResume = async () => {
    if (!resumeText.trim()) {
      alert("Please upload or paste your resume.");
      return;
    }

    setLoading(true);
    setResult(null);

    try {
      const res = await fetch("/api/resume/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          resumeText,
          targetRole,
          jobDescription,
          resumeS3Key,
        }),
      });

      const text = await res.text();

      if (!res.ok) {
        console.error("Resume API error:", text);
        alert("Resume analysis API failed. Please check backend route.");
        return;
      }

      let data: ResumeAnalysisResult;

      try {
        data = JSON.parse(text);
      } catch {
        console.error("Invalid JSON response:", text);
        alert("Invalid response from server.");
        return;
      }

      setResult(data);
    } catch (err) {
      console.error("Resume analyze error:", err);
      alert("Something went wrong while analyzing resume.");
    } finally {
      setLoading(false);
    }
  };

  const matchResumeWithJd = async () => {
    if (!resumeText.trim()) {
      alert("Please upload or paste your resume.");
      return;
    }
    if (!jobDescription.trim()) {
      alert("Please paste a Job Description to run JD matching.");
      return;
    }

    setMatchLoading(true);
    setMatchResult(null);

    try {
      const res = await fetch("/api/resume/match-jd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeText, targetRole, jobDescription, resumeS3Key }),
      });

      const text = await res.text();
      if (!res.ok) {
        console.error("Resume JD match API error:", text);
        alert("JD match API failed. Please check backend route.");
        return;
      }

      setMatchResult(JSON.parse(text));
    } catch (err) {
      console.error("Resume JD match error:", err);
      alert("Something went wrong while matching resume with JD.");
    } finally {
      setMatchLoading(false);
    }
  };

const clearAll = () => {
  setResumeText("");
  setJobDescription("");
  setTargetRole("Full Stack Developer");
  setFileName("");
  setFileSize("");
  setResumeS3Key("");
  setResult(null);
  setMatchResult(null);
};

  const copyResumeText = async () => {
    if (!resumeText.trim()) return;

    await navigator.clipboard.writeText(resumeText);
    alert("Resume text copied!");
  };

  const buildReportText = () => {
    if (!result) return "";

    return `
Resume Analysis Report

Target Role: ${targetRole}

Overall Score: ${result.score ?? 0}/10
ATS Match Score: ${result.ats_score ?? 0}%
Skills Match: ${result.skills_match ?? 0}%
Keyword Match: ${result.keyword_match ?? 0}%

Strengths:
${Array.isArray(result.strengths) && result.strengths.length > 0
        ? result.strengths.map((item) => `- ${item}`).join("\n")
        : "N/A"
      }

Weaknesses:
${Array.isArray(result.weaknesses) && result.weaknesses.length > 0
        ? result.weaknesses.map((item) => `- ${item}`).join("\n")
        : "N/A"
      }

Missing Skills:
${Array.isArray(result.missing_skills) && result.missing_skills.length > 0
        ? result.missing_skills.map((item) => `- ${item}`).join("\n")
        : "N/A"
      }

Improvement Suggestions:
${result.suggestions || "N/A"}

Recommended Roadmap:
${Array.isArray(result.recommended_roadmap) &&
        result.recommended_roadmap.length > 0
        ? result.recommended_roadmap.map((item) => `- ${item}`).join("\n")
        : "N/A"
      }
`;
  };

  const copyResults = async () => {
    if (!result) {
      alert("Please analyze resume first.");
      return;
    }

    await navigator.clipboard.writeText(buildReportText());
    alert("Results copied!");
  };

  const downloadReportPDF = () => {
    if (!result) {
      alert("Please analyze resume first.");
      return;
    }

    const reportText = buildReportText();
    const printWindow = window.open("", "_blank");

    if (!printWindow) {
      alert("Popup blocked. Please allow popups to download report.");
      return;
    }

    printWindow.document.write(`
      <html>
        <head>
          <title>Resume Analysis Report</title>
          <style>
            body {
              font-family: Arial, sans-serif;
              padding: 32px;
              color: #111827;
              line-height: 1.6;
              background: #ffffff;
            }

            h1 {
              color: #2563eb;
              margin-bottom: 8px;
            }

            .subtitle {
              color: #6b7280;
              margin-bottom: 24px;
            }

            .card {
              border: 1px solid #e5e7eb;
              border-radius: 12px;
              padding: 20px;
              margin-bottom: 16px;
              background: #f9fafb;
            }

            pre {
              white-space: pre-wrap;
              font-family: Arial, sans-serif;
              font-size: 14px;
            }
          </style>
        </head>
        <body>
          <h1>Resume Analysis Report</h1>
          <p class="subtitle">Generated by PlacementPrep AI</p>

          <div class="card">
            <pre>${escapeHtml(reportText)}</pre>
          </div>

          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
      </html>
    `);

    printWindow.document.close();
  };

  const shareResults = async () => {
    if (!result) {
      alert("Please analyze resume first.");
      return;
    }

    const reportText = buildReportText();

    try {
      if (navigator.share) {
        await navigator.share({
          title: "Resume Analysis Report",
          text: reportText,
        });
      } else {
        await navigator.clipboard.writeText(reportText);
        alert("Sharing is not supported in this browser. Results copied instead.");
      }
    } catch (error) {
      console.error("Share error:", error);
      await navigator.clipboard.writeText(reportText);
      alert("Unable to share directly. Results copied instead.");
    }
  };

  return (
    <main className="min-h-screen px-4 py-8 sm:px-6 md:px-8 md:py-10">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300 mb-4">
              AI-powered resume feedback
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Resume Analyzer
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-400 sm:text-base">
              Upload your resume, paste a job description, and get ATS-style analysis plus a grounded JD match.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <a
              href="/resume/history"
              className="inline-flex items-center justify-center rounded-xl border border-gray-700 bg-gray-900 px-4 py-2.5 text-sm font-semibold text-gray-200 transition hover:bg-gray-800"
            >
              Resume history
            </a>
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex items-center justify-center rounded-xl border border-gray-700 px-4 py-2.5 text-sm font-semibold text-gray-300 transition hover:border-red-500/60 hover:text-red-300 cursor-pointer"
            >
              Clear all
            </button>
          </div>
        </div>

        {/* Input grid */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          {/* Upload */}
          <section className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 shadow-xl shadow-black/20">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600/15 text-sm font-semibold text-blue-300">1</span>
              <div>
                <h2 className="font-semibold text-white">Upload resume</h2>
                <p className="text-xs text-gray-500">PDF or TXT, max 5 MB</p>
              </div>
            </div>

            <label className="group flex h-44 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-700 bg-gray-950/40 px-4 text-center transition hover:border-blue-500/70 hover:bg-gray-950/70">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-gray-800 text-gray-300 group-hover:text-blue-300">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <path d="M14 2v6h6M12 18v-6M9 15l3-3 3 3" />
                </svg>
              </div>
              <p className="text-sm font-medium text-gray-200">Choose a resume file</p>
              <p className="mt-1 text-xs text-gray-500">Text is extracted locally in your browser</p>
              <span className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition group-hover:bg-blue-500">
                Browse file
              </span>
              <input
                type="file"
                accept=".pdf,.txt"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            {fileName && (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-gray-700 bg-gray-800/70 p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-gray-100">{fileName}</p>
                  <p className="text-xs text-gray-400">{fileSize}{resumeS3Key ? " - saved to storage" : ""}</p>
                </div>
                <span className="shrink-0 rounded-full bg-green-500/15 px-2.5 py-1 text-xs font-medium text-green-300">
                  Ready
                </span>
              </div>
            )}

            {(fileLoading || uploadingToS3) && (
              <div className="mt-4 flex items-center gap-2 text-sm text-blue-300">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-blue-400/30 border-t-blue-400" />
                {uploadingToS3 ? "Uploading resume..." : "Reading file..."}
              </div>
            )}
          </section>

          {/* Extracted text */}
          <section className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 shadow-xl shadow-black/20">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600/15 text-sm font-semibold text-blue-300">2</span>
                <div>
                  <h2 className="font-semibold text-white">Resume text</h2>
                  <p className="text-xs text-gray-500">Review or paste manually</p>
                </div>
              </div>
              <button
                type="button"
                onClick={copyResumeText}
                disabled={!resumeText.trim()}
                className="rounded-lg border border-gray-700 bg-gray-800 px-3 py-1.5 text-xs font-medium text-gray-200 transition hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                Copy text
              </button>
            </div>

            <textarea
              value={resumeText}
              onChange={(e) => setResumeText(e.target.value)}
              placeholder="Paste your resume here, or upload a PDF/TXT file..."
              className="h-72 w-full resize-none rounded-xl border border-gray-700 bg-gray-950/70 p-4 text-sm leading-6 text-gray-200 placeholder:text-gray-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
            <div className="mt-2 flex items-center justify-between text-xs text-gray-500">
              <span>{resumeText.trim() ? "Text ready for analysis" : "No resume text yet"}</span>
              <span>{resumeText.length.toLocaleString()} chars</span>
            </div>
          </section>

          {/* Role + JD */}
          <section className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5 shadow-xl shadow-black/20">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600/15 text-sm font-semibold text-blue-300">3</span>
              <div>
                <h2 className="font-semibold text-white">Target role & JD</h2>
                <p className="text-xs text-gray-500">JD improves ATS/JD-match quality</p>
              </div>
            </div>

            <label className="mb-2 block text-sm font-medium text-gray-300">Target role</label>
            <select
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              className="w-full rounded-xl border border-gray-700 bg-gray-950/70 p-3 text-sm text-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            >
              {targetRoles.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>

            <div className="mt-5 mb-2 flex items-center justify-between gap-3">
              <label className="block text-sm font-medium text-gray-300">
                Job description <span className="font-normal text-gray-500">(optional for analyze, needed for JD match)</span>
              </label>
              <span className="text-xs text-gray-500">{jobDescription.length}/3000</span>
            </div>
            <textarea
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste the job description here..."
              maxLength={3000}
              className="h-44 w-full resize-none rounded-xl border border-gray-700 bg-gray-950/70 p-4 text-sm leading-6 text-gray-200 placeholder:text-gray-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
            <p className="mt-2 text-xs text-gray-500">
              Tip: include responsibilities and required skills for a better match.
            </p>
          </section>
        </div>

        {/* Actions */}
        <div className="rounded-2xl border border-gray-800 bg-gray-900/60 p-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-center">
            <button
              type="button"
              onClick={analyzeResume}
              disabled={loading || fileLoading || uploadingToS3 || !resumeText.trim()}
              className="inline-flex w-full items-center justify-center rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50 md:max-w-xs cursor-pointer"
            >
              {uploadingToS3 ? "Uploading resume..." : loading ? "Analyzing resume..." : "Analyze resume"}
            </button>

            <button
              type="button"
              onClick={matchResumeWithJd}
              disabled={matchLoading || fileLoading || uploadingToS3 || !resumeText.trim() || !jobDescription.trim()}
              className="inline-flex w-full items-center justify-center rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50 md:max-w-xs cursor-pointer"
              title={!jobDescription.trim() ? "Paste a job description to enable JD matching" : "Match resume against the job description"}
            >
              {matchLoading ? "Matching with JD..." : "Match resume with JD"}
            </button>
          </div>
          <p className="mt-3 text-center text-xs text-gray-500">
            {!jobDescription.trim()
              ? "JD matching needs a job description. Resume analysis can run without it."
              : "JD match uses hybrid retrieval (pgvector + lexical + reranker) when available."}
          </p>
        </div>      {/* JD Match Results */}
      {matchResult && (
        <section className="rounded-2xl border border-emerald-700/30 bg-gray-900/80 p-5 sm:p-6 shadow-xl shadow-black/20">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between mb-5">
            <div>
              <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
                JD match (hybrid RAG)
              </div>
              <h2 className="text-2xl font-bold text-white">Job description match</h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-400">
                {matchResult.summary || "Resume matched against the provided job description."}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl border border-gray-800 bg-gray-950/60 px-4 py-3 text-xs text-gray-400 sm:min-w-[320px]">
              <div><span className="text-gray-500">Source</span><div className="mt-0.5 font-medium text-gray-200">{matchResult.source || "ai"}</div></div>
              <div><span className="text-gray-500">Method</span><div className="mt-0.5 font-medium text-gray-200">{matchResult.retrieval?.method || "lexical"}</div></div>
              <div><span className="text-gray-500">JD chunks</span><div className="mt-0.5 font-medium text-gray-200">{matchResult.retrieval?.jdChunksUsed ?? 0}/{matchResult.retrieval?.jdChunksTotal ?? 0}</div></div>
              <div><span className="text-gray-500">Resume chunks</span><div className="mt-0.5 font-medium text-gray-200">{matchResult.retrieval?.resumeChunksUsed ?? 0}/{matchResult.retrieval?.resumeChunksTotal ?? 0}</div></div>
              {matchResult.retrieval?.embeddingProvider && (
                <div><span className="text-gray-500">Embeddings</span><div className="mt-0.5 font-medium text-gray-200">{matchResult.retrieval.embeddingProvider}</div></div>
              )}
              {typeof matchResult.retrieval?.vectorChunksStored === "number" && (
                <div><span className="text-gray-500">Stored chunks</span><div className="mt-0.5 font-medium text-gray-200">{matchResult.retrieval.vectorChunksStored}</div></div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            <ScoreCard title="JD Match" value={`${matchResult.match_score ?? 0}%`} subtitle="Overall fit" color="text-emerald-400" />
            <ScoreCard title="ATS Match" value={`${matchResult.ats_score ?? 0}%`} subtitle="ATS estimate" color="text-yellow-400" />
            <ScoreCard title="Skills Match" value={`${matchResult.skills_match ?? 0}%`} subtitle="Relevant skills" color="text-blue-400" />
            <ScoreCard title="Keyword Match" value={`${matchResult.keyword_match ?? 0}%`} subtitle="Keyword overlap" color="text-purple-400" />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <FeedbackCard title="Matched keywords" icon="+" color="text-green-400" items={matchResult.matched_keywords} />
            <FeedbackCard title="Missing keywords" icon="!" color="text-yellow-400" items={matchResult.missing_keywords} />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <FeedbackCard title="Strengths for this JD" icon="+" color="text-green-400" items={matchResult.strengths} />
            <FeedbackCard title="Gaps / improvements" icon="-" color="text-red-400" items={matchResult.gaps} />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <FeedbackCard title="Suggested resume bullets" icon="*" color="text-blue-400" items={matchResult.suggested_bullets} />
            <FeedbackCard title="JD-based interview questions" icon="?" color="text-purple-400" items={matchResult.interview_questions} />
          </div>
        </section>
      )}

      {/* Results */}
      {result && (
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-white">Analysis results</h2>
              <p className="mt-1 text-sm text-gray-400">General resume feedback for the selected target role.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
            <ScoreCard title="Overall score" value={`${result.score ?? 0}/10`} subtitle="Resume quality" color="text-green-400" />
            <ScoreCard title="ATS match" value={`${result.ats_score ?? 0}%`} subtitle="Role/JD fit" color="text-yellow-400" />
            <ScoreCard title="Skills match" value={`${result.skills_match ?? 0}%`} subtitle="Relevant skills" color="text-blue-400" />
            <ScoreCard title="Keyword match" value={`${result.keyword_match ?? 0}%`} subtitle="Keyword coverage" color="text-purple-400" />
            <ScoreCard title="Target role" value={targetRole} subtitle="Selected profile" color="text-emerald-400" />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <FeedbackCard title="Strengths" icon="+" color="text-green-400" items={result.strengths} />
            <FeedbackCard title="Weaknesses" icon="-" color="text-red-400" items={result.weaknesses} />
            <FeedbackCard title="Missing skills" icon="!" color="text-yellow-400" items={result.missing_skills} />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5">
              <h3 className="text-lg font-semibold text-white mb-3">Improvement suggestions</h3>
              <p className="text-sm leading-7 text-gray-300">
                {result.suggestions || "No suggestions available."}
              </p>
            </div>

            <div className="rounded-2xl border border-gray-800 bg-gray-900/80 p-5">
              <h3 className="text-lg font-semibold text-white mb-3">Recommended roadmap</h3>
              <ul className="space-y-2 text-sm text-gray-300">
                {(result.recommended_roadmap || [
                  "Docker and containerization",
                  "CI/CD with GitHub Actions",
                  "Cloud deployment basics",
                  "Testing with Jest or Cypress",
                  "System design basics",
                ]).map((item, index) => (
                  <li key={index} className="flex gap-2">
                    <span className="mt-0.5 text-blue-400">-</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={downloadReportPDF}
              className="rounded-xl border border-purple-500/50 px-5 py-2.5 text-sm font-medium text-purple-300 transition hover:bg-purple-500/10 cursor-pointer"
            >
              Download report PDF
            </button>
            <button
              type="button"
              onClick={copyResults}
              className="rounded-xl border border-blue-500/50 px-5 py-2.5 text-sm font-medium text-blue-300 transition hover:bg-blue-500/10 cursor-pointer"
            >
              Copy results
            </button>
            <button
              type="button"
              onClick={shareResults}
              className="rounded-xl border border-gray-700 px-5 py-2.5 text-sm font-medium text-gray-200 transition hover:bg-gray-800 cursor-pointer"
            >
              Share results
            </button>
          </div>
        </section>
      )}
      </div>
    </main>
  );
}

function ScoreCard({
  title,
  value,
  subtitle,
  color,
}: {
  title: string;
  value: string;
  subtitle: string;
  color: string;
}) {
  return (
    <div className="rounded-2xl border border-gray-800 bg-gray-900/70 p-5 text-center">
      <p className="mb-3 text-sm text-gray-400">{title}</p>
      <div className={`mx-auto mb-3 flex h-24 w-24 items-center justify-center rounded-full border-4 border-gray-700/80 bg-gray-950/40 ${color}`}>
        <span className="px-2 text-center text-base font-bold text-white break-words">
          {value}
        </span>
      </div>
      <p className={`text-sm font-medium ${color}`}>{subtitle}</p>
    </div>
  );
}

function FeedbackCard({
  title,
  icon,
  color,
  items,
}: {
  title: string;
  icon: string;
  color: string;
  items?: string[];
}) {
  return (
    <div className="rounded-2xl border border-gray-800 bg-gray-900/70 p-5">
      <h3 className={`mb-3 text-lg font-semibold ${color}`}>
        <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-md bg-gray-800 text-sm">{icon}</span>
        {title}
      </h3>
      <ul className="space-y-2 text-sm text-gray-300">
        {Array.isArray(items) && items.length > 0 ? (
          items.map((item, index) => (
            <li key={index} className="flex gap-2">
              <span className={`${color} mt-0.5`}>-</span>
              <span className="leading-6">{item}</span>
            </li>
          ))
        ) : (
          <li className="text-gray-500">No data available.</li>
        )}
      </ul>
    </div>
  );
}