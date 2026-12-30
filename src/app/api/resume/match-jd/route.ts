import { NextResponse } from "next/server";
import axios from "axios";
import { auth } from "@clerk/nextjs/server";
import {
  rateLimit,
  rateLimitUnavailableResponse,
  tooManyRequestsResponse,
  configuredRateLimit,
} from "@/lib/rate-limit";
import { readJsonWithLimit } from "@/lib/request-body.mjs";
import {
  buildContextBlock,
  chunkText,
  cleanText,
  extractKeywords,
  retrieveRelevantChunks,
} from "@/lib/rag";
import { buildHybridContext, type HybridContext } from "@/lib/vector-rag";
import { getCurrentDbUserId } from "@/lib/user";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

type MatchResult = {
  match_score: number;
  ats_score: number;
  skills_match: number;
  keyword_match: number;
  matched_keywords: string[];
  missing_keywords: string[];
  strengths: string[];
  gaps: string[];
  suggested_bullets: string[];
  interview_questions: string[];
  summary: string;
};

function getErrorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    return (
      error.response?.data?.error ||
      error.response?.data?.message ||
      error.message ||
      "Axios request failed."
    );
  }
  if (error instanceof Error) return error.message;
  return "Unknown error occurred.";
}

function extractJson(text: string) {
  const cleaned = String(text || "")
    .replace(/```json/g, "")
    .replace(/```/g, "")
    .trim();
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error("No valid JSON object found in AI response.");
  }
  return cleaned.slice(firstBrace, lastBrace + 1);
}

function clampNumber(value: unknown, min: number, max: number) {
  const n = Number(value);
  if (Number.isNaN(n)) return min;
  // Some models emit 0-1 ratios (0.85) despite a 0-100 instruction.
  const scaled = n > 0 && n <= 1 && max === 100 ? n * 100 : n;
  return Math.min(Math.max(Math.round(scaled), min), max);
}

function normalizeStringArray(value: unknown, limit = 10) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, limit);
}

function normalizeResult(
  parsed: Partial<MatchResult>,
  fallback: MatchResult
): MatchResult {
  return {
    match_score: clampNumber(parsed.match_score ?? fallback.match_score, 0, 100),
    ats_score: clampNumber(parsed.ats_score ?? fallback.ats_score, 0, 100),
    skills_match: clampNumber(parsed.skills_match ?? fallback.skills_match, 0, 100),
    keyword_match: clampNumber(parsed.keyword_match ?? fallback.keyword_match, 0, 100),
    matched_keywords: normalizeStringArray(parsed.matched_keywords, 12).length
      ? normalizeStringArray(parsed.matched_keywords, 12)
      : fallback.matched_keywords,
    missing_keywords: normalizeStringArray(parsed.missing_keywords, 12).length
      ? normalizeStringArray(parsed.missing_keywords, 12)
      : fallback.missing_keywords,
    strengths: normalizeStringArray(parsed.strengths, 6).length
      ? normalizeStringArray(parsed.strengths, 6)
      : fallback.strengths,
    gaps: normalizeStringArray(parsed.gaps, 6).length
      ? normalizeStringArray(parsed.gaps, 6)
      : fallback.gaps,
    suggested_bullets: normalizeStringArray(parsed.suggested_bullets, 5).length
      ? normalizeStringArray(parsed.suggested_bullets, 5)
      : fallback.suggested_bullets,
    interview_questions: normalizeStringArray(parsed.interview_questions, 7).length
      ? normalizeStringArray(parsed.interview_questions, 7)
      : fallback.interview_questions,
    summary:
      typeof parsed.summary === "string" && parsed.summary.trim()
        ? parsed.summary.trim()
        : fallback.summary,
  };
}

function buildFallbackResult(
  resumeText: string,
  jdText: string,
  targetRole: string
): MatchResult {
  const jdKeywords = extractKeywords(jdText, 18);
  const resumeTokens = new Set(
    extractKeywords(resumeText, 200).map((t) => t.toLowerCase())
  );
  const matched = jdKeywords.filter((k) => resumeTokens.has(k.toLowerCase()));
  const missing = jdKeywords
    .filter((k) => !resumeTokens.has(k.toLowerCase()))
    .slice(0, 10);
  const keywordMatch = jdKeywords.length
    ? Math.round((matched.length / jdKeywords.length) * 100)
    : 40;
  const matchScore = Math.max(
    25,
    Math.min(85, Math.round(keywordMatch * 0.7 + 20))
  );
  return {
    match_score: matchScore,
    ats_score: Math.max(20, Math.min(90, matchScore - 2)),
    skills_match: Math.max(20, Math.min(90, keywordMatch)),
    keyword_match: keywordMatch,
    matched_keywords: matched.slice(0, 10),
    missing_keywords: missing,
    strengths: [
      "Resume contains relevant experience/projects that can be aligned to the JD.",
    ],
    gaps: missing.length
      ? [
          "Some JD keywords/skills are missing or not clearly highlighted in the resume.",
        ]
      : ["Resume should quantify impact more clearly for this JD."],
    suggested_bullets: [
      `Implemented a ${targetRole || "target role"}-relevant project and highlighted measurable impact using JD keywords.`,
      "Added metrics (performance, users, latency, accuracy, or scale) to strengthen resume bullets.",
    ],
    interview_questions: [
      `Walk me through a project most relevant to this ${targetRole || "role"}.`,
      "Which skills from this JD have you used in real projects?",
      "What is a technical challenge you solved that matches this role's requirements?",
      "How would you improve your current project for production use?",
      "Explain a core concept mentioned in the job description.",
    ],
    summary:
      "Fallback JD-match analysis generated using lexical keyword overlap because the AI response was unavailable.",
  };
}

async function saveMatchReport(params: {
  dbUserId: string;
  targetRole: string;
  result: MatchResult;
  source: "ai" | "fallback";
  retrieval: Record<string, unknown>;
  hybrid: HybridContext | null;
}) {
  const { dbUserId, targetRole, result, source, retrieval, hybrid } = params;
  try {
    await prisma.jdMatchReport.create({
      data: {
        userId: dbUserId,
        targetRole,
        matchScore: result.match_score,
        atsScore: result.ats_score,
        skillsMatch: result.skills_match,
        keywordMatch: result.keyword_match,
        matchedKeywords: result.matched_keywords,
        missingKeywords: result.missing_keywords,
        strengths: result.strengths,
        gaps: result.gaps,
        suggestedBullets: result.suggested_bullets,
        interviewQuestions: result.interview_questions,
        summary: result.summary,
        source,
        retrievalMethod: String(retrieval.method),
        embeddingProvider: hybrid?.embeddingProvider ?? null,
        resumeSourceId: hybrid?.resumeSourceId ?? null,
        jdSourceId: hybrid?.jdSourceId ?? null,
      },
    });
  } catch (error: unknown) {
    console.warn("JD MATCH REPORT PERSIST FAILED:", getErrorMessage(error));
  }
}

export async function POST(req: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorized. Please login first." },
        { status: 401 }
      );
    }

    const limitResult = await rateLimit({
      key: `${userId}:resume-match-jd`,
      prefix: "ai-api",
      limit: configuredRateLimit("RATE_LIMIT_RESUME_MATCH_JD_PER_5_MINUTES", 5),
      windowSeconds: 300,
    });
    if (limitResult.status === "unavailable") {
      return rateLimitUnavailableResponse(limitResult);
    }
    if (!limitResult.success) return tooManyRequestsResponse(limitResult);

    const parsedBody = await readJsonWithLimit<Record<string, unknown>>(
      req,
      160 * 1024
    );
    if (!parsedBody.success) {
      return NextResponse.json(
        { error: parsedBody.error },
        { status: parsedBody.status }
      );
    }

    const resumeText =
      typeof parsedBody.data.resumeText === "string"
        ? cleanText(parsedBody.data.resumeText)
        : "";
    const jobDescription =
      typeof parsedBody.data.jobDescription === "string"
        ? cleanText(parsedBody.data.jobDescription)
        : "";
    const targetRole =
      typeof parsedBody.data.targetRole === "string"
        ? parsedBody.data.targetRole.trim().slice(0, 120)
        : "Software Developer";

    if (!resumeText) {
      return NextResponse.json(
        { error: "Resume text is required." },
        { status: 400 }
      );
    }
    if (!jobDescription) {
      return NextResponse.json(
        { error: "Job description is required for JD matching." },
        { status: 400 }
      );
    }
    if (resumeText.length > 90_000 || jobDescription.length > 30_000) {
      return NextResponse.json(
        { error: "Resume text or job description is too large." },
        { status: 413 }
      );
    }

    let dbUserId: string | null = null;
    try {
      dbUserId = (await getCurrentDbUserId())?.id ?? null;
    } catch (dbError: unknown) {
      console.warn("JD MATCH DB USER LOOKUP FAILED:", getErrorMessage(dbError));
    }

    // Best-effort pgvector + LangChain hybrid retrieval; degrades to lexical MVP.
    const hybrid = dbUserId
      ? await buildHybridContext({
          dbUserId,
          resumeText,
          jobDescription,
          targetRole,
        })
      : null;

    const resumeChunks = chunkText(resumeText, {
      source: "resume",
      maxChars: 900,
      overlap: 120,
    });
    const jdChunks = chunkText(jobDescription, {
      source: "jd",
      maxChars: 700,
      overlap: 100,
    });

    const jdQuery = `Target role: ${targetRole}\n${jobDescription.slice(0, 2000)}`;
    const resumeQuery = `Target role: ${targetRole}\n${jobDescription.slice(0, 1500)}\n${extractKeywords(jobDescription, 20).join(" ")}`;

    const lexicalResumeChunks = retrieveRelevantChunks({
      query: resumeQuery,
      chunks: resumeChunks,
      topK: 5,
    });
    const lexicalJdChunks = retrieveRelevantChunks({
      query: jdQuery,
      chunks: jdChunks,
      topK: 5,
    });

    const topResumeChunks = hybrid?.used ? hybrid.resumeChunks : lexicalResumeChunks;
    const topJdChunks = hybrid?.used ? hybrid.jdChunks : lexicalJdChunks;

    const jdKeywords = extractKeywords(jobDescription, 20);
    const resumeKeywords = extractKeywords(resumeText, 40);
    const resumeKeywordSet = new Set(
      resumeKeywords.map((k) => k.toLowerCase())
    );
    const matchedKeywords = jdKeywords
      .filter((k) => resumeKeywordSet.has(k.toLowerCase()))
      .slice(0, 12);
    const missingKeywords = jdKeywords
      .filter((k) => !resumeKeywordSet.has(k.toLowerCase()))
      .slice(0, 12);
    const fallback = buildFallbackResult(resumeText, jobDescription, targetRole);

    const retrieval = {
      resumeChunksTotal: resumeChunks.length,
      jdChunksTotal: jdChunks.length,
      resumeChunksUsed: topResumeChunks.length,
      jdChunksUsed: topJdChunks.length,
      method: hybrid?.used
        ? hybrid.method
        : "lexical-chunk-retrieval (RAG-lite MVP)",
      vectorStore: hybrid?.used ? "pgvector (Neon Postgres)" : "none",
      embeddingProvider: hybrid?.embeddingProvider ?? "none",
      vectorSpace: hybrid?.embeddingEffectiveProvider ?? "none",
      embeddingDegraded: hybrid?.embeddingDegraded ?? false,
      rerankUsed: hybrid?.used ? hybrid.rerankUsed : false,
      vectorChunksStored: hybrid?.chunksStored ?? 0,
      ...(hybrid?.error ? { vectorError: hybrid.error } : {}),
    };

    if (!process.env.GROQ_API_KEY) {
      if (dbUserId) {
        await saveMatchReport({
          dbUserId,
          targetRole,
          result: fallback,
          source: "fallback",
          retrieval,
          hybrid,
        });
      }
      return NextResponse.json({ ...fallback, source: "fallback", retrieval });
    }

    const contextBlock = `${buildContextBlock(topJdChunks, "JOB DESCRIPTION")}\n\n${buildContextBlock(topResumeChunks, "RESUME")}`;
    const prompt = `You are an ATS and placement coach. Analyze how well the resume matches the job description.

Target Role: ${targetRole}

Use ONLY the retrieved context below as evidence. If something is missing in context, treat it as missing/unclear.

RETRIEVED CONTEXT:
${contextBlock}

PRECOMPUTED KEYWORD HINTS (for reference, verify against context):
Matched: ${matchedKeywords.join(", ") || "None"}
Missing: ${missingKeywords.join(", ") || "None"}

Return ONLY valid JSON in this exact format:
{
  "match_score": 0,
  "ats_score": 0,
  "skills_match": 0,
  "keyword_match": 0,
  "matched_keywords": ["keyword1"],
  "missing_keywords": ["keyword1"],
  "strengths": ["point1"],
  "gaps": ["point1"],
  "suggested_bullets": ["bullet1"],
  "interview_questions": ["question1"],
  "summary": "short summary"
}

Rules:
- Scores must be integers on a 0-100 percentage scale (e.g. 85, never 0.85).
- Be specific to this JD and resume.
- suggested_bullets should be resume-ready and quantified where possible (use realistic placeholders if metrics missing).
- interview_questions should be based on JD requirements and resume gaps.
- No markdown, no extra text.`;

    // Groq GPT-OSS is a reasoning model: low reasoning effort + enough completion
    // tokens avoids `json_validate_failed` (empty generation) on JSON mode.
    const callGroq = async (userPrompt: string, maxCompletionTokens: number) => {
      const aiResponse = await axios.post(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          model: "openai/gpt-oss-20b",
          messages: [{ role: "user", content: userPrompt }],
          response_format: { type: "json_object" },
          reasoning_effort: "low",
          include_reasoning: false,
          temperature: 0.5,
          max_completion_tokens: maxCompletionTokens,
        },
        {
          headers: {
            Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
            "Content-Type": "application/json",
          },
          timeout: 25000,
        }
      );
      return aiResponse.data?.choices?.[0]?.message?.content || "";
    };

    let aiText = "";
    try {
      aiText = await callGroq(
        `Return strict JSON only. No markdown or explanation.\n\n${prompt}`,
        4000
      );
      if (!aiText.trim()) {
        // Retry once with a shorter grounded context if the model ran out of tokens.
        const shortContext = `${buildContextBlock(topJdChunks.slice(0, 3), "JOB DESCRIPTION")}\n\n${buildContextBlock(topResumeChunks.slice(0, 3), "RESUME")}`;
        const shortPrompt = prompt.replace(contextBlock, shortContext);
        aiText = await callGroq(
          `Return strict JSON only. No markdown or explanation.\n\n${shortPrompt}`,
          6000
        );
      }
      const parsed = JSON.parse(extractJson(aiText));
      const normalized = normalizeResult(parsed, fallback);

      if (dbUserId) {
        await saveMatchReport({
          dbUserId,
          targetRole,
          result: normalized,
          source: "ai",
          retrieval,
          hybrid,
        });
      }
      return NextResponse.json({ ...normalized, source: "ai", retrieval });
    } catch (aiError: unknown) {
      console.error("RESUME MATCH JD AI ERROR:", getErrorMessage(aiError));
      if (aiText) {
        console.error(
          "RESUME MATCH JD AI RAW (first 500 chars):",
          aiText.slice(0, 500)
        );
      }
      const fallbackResponse = {
        ...fallback,
        source: "fallback" as const,
        summary: `${fallback.summary} (AI parse/call failed; fallback shown.)`,
        retrieval,
      };
      if (dbUserId) {
        await saveMatchReport({
          dbUserId,
          targetRole,
          result: fallbackResponse,
          source: "fallback",
          retrieval,
          hybrid,
        });
      }
      return NextResponse.json(fallbackResponse);
    }
  } catch (error: unknown) {
    console.error("RESUME MATCH JD ERROR:", getErrorMessage(error));
    return NextResponse.json(
      { error: "Failed to match resume with job description." },
      { status: 500 }
    );
  }
}
