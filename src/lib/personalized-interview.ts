import axios from "axios";
import { prisma } from "@/lib/prisma";
import { hybridRetrieveChunks, type RetrievalResult } from "@/lib/vector-rag";
import { extractKeywords } from "@/lib/rag";

export type PersonalizedQuestion = {
  question: string;
  focus: string;
  basis: string;
};

export type PersonalizedPrep = {
  questions: PersonalizedQuestion[];
  source: "ai" | "hybrid-rag" | "fallback";
  groundedIn: {
    reportId: string | null;
    targetRole: string;
    resumeSourceId: string | null;
    jdSourceId: string | null;
    chunksUsed: number;
    embeddingProvider: string | null;
    retrievalMethod: string;
  };
  warning?: string;
};

function buildFallbackQuestions(params: {
  targetRole: string;
  difficulty: string;
  count: number;
  gaps: string[];
  missingKeywords: string[];
  strengths: string[];
  resumeText: string;
}): PersonalizedQuestion[] {
  const { targetRole, difficulty, count, gaps, missingKeywords, strengths, resumeText } = params;
  const role = targetRole || "Software Developer";
  const candidates: PersonalizedQuestion[] = [];

  for (const keyword of missingKeywords.slice(0, 4)) {
    candidates.push({
      question: `The JD requires ${keyword}, but your resume does not highlight it. How would you demonstrate hands-on experience with ${keyword} in a ${role} interview?`,
      focus: keyword,
      basis: "JD gap",
    });
  }

  for (const gap of gaps.slice(0, 3)) {
    candidates.push({
      question: `Your last JD match flagged: "${gap}". What concrete step would you take in your next project to close this gap?`,
      focus: "Improvement area",
      basis: "Saved JD report gap",
    });
  }

  const resumeTopics = extractKeywords(resumeText, 12).slice(0, 3);
  for (const topic of resumeTopics) {
    candidates.push({
      question: `Walk me through how you used ${topic} in one of your projects, and what trade-offs did you make for a ${role} role?`,
      focus: topic,
      basis: "Retrieved resume chunk",
    });
  }

  for (const strength of strengths.slice(0, 2)) {
    candidates.push({
      question: `Tell me about a specific situation that proves this strength: "${strength}". What was the measurable outcome?`,
      focus: "Strength validation",
      basis: "Saved JD report strength",
    });
  }

  const defaults: string[] = [
    `Which project best prepares you for a ${role} role, and how would you scale it for production?`,
    `What is the hardest technical problem you solved recently, and how did you verify the fix?`,
    `How do you prioritize tasks when a deadline conflicts with code quality?`,
  ];
  candidates.push(...defaults.map((q) => ({
    question: q,
    focus: "Core interview readiness",
    basis: "General",
  })));

  const difficultyPrefix: Record<string, string> = {
    Easy: "",
    Medium: "Follow-up: ",
    Hard: "Deep dive: ",
  };
  const prefix = difficultyPrefix[difficulty] || "";

  return candidates
    .slice(0, count)
    .map((item) => ({
      ...item,
      question: `${prefix}${item.question}`.trim(),
    }));
}

/**
 * Generates interview questions grounded in the user's persisted pgvector chunks
 * and latest JD match report. Never throws: falls back to deterministic questions.
 */
export async function generatePersonalizedQuestions(params: {
  dbUserId: string;
  targetRole?: string;
  difficulty?: string;
  count?: number;
}): Promise<PersonalizedPrep> {
  const { dbUserId } = params;
  const difficulty = ["Easy", "Medium", "Hard"].includes(params.difficulty || "")
    ? params.difficulty!
    : "Medium";
  const count = Math.min(8, Math.max(3, Number(params.count) || 5));

  const latestReport = await prisma.jdMatchReport.findFirst({
    where: {
      userId: dbUserId,
      ...(params.targetRole ? { targetRole: { equals: params.targetRole, mode: "insensitive" } } : {}),
    },
    orderBy: { createdAt: "desc" },
  });
  const targetRole = (params.targetRole || latestReport?.targetRole || "Software Developer").slice(0, 120);

  const latestChunks = await prisma.documentChunk.findMany({
    where: { userId: dbUserId },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { sourceType: true, sourceId: true },
  });
  const resumeSourceId =
    latestReport?.resumeSourceId ||
    latestChunks.find((c) => c.sourceType === "resume")?.sourceId ||
    null;
  const jdSourceId =
    latestReport?.jdSourceId ||
    latestChunks.find((c) => c.sourceType === "jd")?.sourceId ||
    null;

  const gapTerms = [
    ...(latestReport?.missingKeywords || []).slice(0, 8),
    ...(latestReport?.gaps || []).slice(0, 3),
  ];
  const query = `Target role: ${targetRole}\n${gapTerms.join("\n")}`;

  let resumeChunkTexts: string[] = [];
  let jdChunkTexts: string[] = [];
  let chunksUsed = 0;
  let embeddingProvider: string | null = latestReport?.embeddingProvider || null;
  let retrievalMethod = "lexical-report-personalization";

  try {
    const emptyResult: RetrievalResult = { chunks: [], rerankUsed: false };
    const [resumeResult, jdResult] = await Promise.all([
      resumeSourceId
        ? hybridRetrieveChunks({
            dbUserId,
            sourceType: "resume",
            sourceId: resumeSourceId,
            query,
            topK: 3,
          })
        : Promise.resolve(emptyResult),
      jdSourceId
        ? hybridRetrieveChunks({
            dbUserId,
            sourceType: "jd",
            sourceId: jdSourceId,
            query,
            topK: 3,
          })
        : Promise.resolve(emptyResult),
    ]);
    resumeChunkTexts = resumeResult.chunks.map((c) => c.text);
    jdChunkTexts = jdResult.chunks.map((c) => c.text);
    chunksUsed = resumeResult.chunks.length + jdResult.chunks.length;
    if (chunksUsed > 0) {
      retrievalMethod = `hybrid-pgvector-langchain-rrf${
        resumeResult.rerankUsed || jdResult.rerankUsed ? "+rerank" : ""
      }`;
      const providerRow = await prisma.documentChunk.findFirst({
        where: { userId: dbUserId },
        orderBy: { createdAt: "desc" },
        select: { metadata: true },
      });
      const meta = providerRow?.metadata;
      if (meta && typeof meta === "object" && "embeddingProvider" in meta) {
        embeddingProvider = String((meta as Record<string, unknown>).embeddingProvider);
      }
    }
  } catch (error: unknown) {
    console.warn("PERSONALIZED PREP RETRIEVAL FALLBACK:", error instanceof Error ? error.message : error);
    retrievalMethod = "lexical-report-personalization (vector fallback)";
  }

  const fallbackQuestions = buildFallbackQuestions({
    targetRole,
    difficulty,
    count,
    gaps: latestReport?.gaps || [],
    missingKeywords: latestReport?.missingKeywords || [],
    strengths: latestReport?.strengths || [],
    resumeText: resumeChunkTexts.join("\n") || targetRole,
  });

  const groundedIn = {
    reportId: latestReport?.id ?? null,
    targetRole,
    resumeSourceId,
    jdSourceId,
    chunksUsed,
    embeddingProvider,
    retrievalMethod,
  };

  const fallbackResult: PersonalizedPrep = {
    questions: fallbackQuestions,
    source: chunksUsed > 0 ? "hybrid-rag" : "fallback",
    groundedIn,
  };

  if (!process.env.GROQ_API_KEY) {
    return { ...fallbackResult, warning: "GROQ_API_KEY is missing; used deterministic grounded questions." };
  }

  const context = [
    jdChunkTexts.length ? `JD CHUNKS:\n${jdChunkTexts.map((t, i) => `[JD ${i + 1}] ${t}`).join("\n")}` : "",
    resumeChunkTexts.length ? `RESUME CHUNKS:\n${resumeChunkTexts.map((t, i) => `[RESUME ${i + 1}] ${t}`).join("\n")}` : "",
    latestReport?.missingKeywords?.length
      ? `JD GAPS / MISSING SKILLS: ${latestReport.missingKeywords.join(", ")}`
      : "",
    latestReport?.gaps?.length
      ? `PREVIOUS MATCH GAPS: ${latestReport.gaps.join(" | ")}`
      : "",
    latestReport?.strengths?.length
      ? `VALIDATED STRENGTHS: ${latestReport.strengths.join(" | ")}`
      : "",
  ].filter(Boolean).join("\n\n");

  const prompt = `You are a placement interview coach. Generate ${count} ${difficulty}-level interview questions tailored to this candidate for the role "${targetRole}".

Ground every question in the retrieved evidence below. Prioritize JD gaps, missing skills, and specific resume projects. Do NOT ask generic questions.

EVIDENCE:
${context || "No saved resume/JD context found yet; ask role-specific questions."}

Return ONLY valid JSON in this exact format:
{"questions":[{"question":"...","focus":"short skill/topic","basis":"JD gap | Resume chunk | Saved report gap | Strength validation"}]}

Rules:
- Exactly ${count} questions, each distinct and specific.
- No markdown, no extra text.`;

  try {
    const res = await axios.post(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        model: "openai/gpt-oss-20b",
        messages: [{ role: "user", content: `Return strict JSON only.\n\n${prompt}` }],
        response_format: { type: "json_object" },
        reasoning_effort: "low",
        include_reasoning: false,
        temperature: 0.5,
        max_completion_tokens: 2500,
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
          "Content-Type": "application/json",
        },
        timeout: 20000,
      }
    );

    const text = res.data?.choices?.[0]?.message?.content || "";
    const first = text.indexOf("{");
    const last = text.lastIndexOf("}");
    if (first === -1 || last === -1) throw new Error("No JSON object in AI response.");
    const parsed = JSON.parse(text.slice(first, last + 1)) as {
      questions?: Array<{ question?: unknown; focus?: unknown; basis?: unknown }>;
    };
    const questions = (Array.isArray(parsed.questions) ? parsed.questions : [])
      .filter((q) => typeof q.question === "string" && q.question.trim())
      .map((q) => ({
        question: String(q.question).trim(),
        focus: typeof q.focus === "string" ? q.focus.trim().slice(0, 60) : targetRole,
        basis: typeof q.basis === "string" ? q.basis.trim().slice(0, 50) : "Grounded evidence",
      }))
      .slice(0, count);

    if (questions.length < 2) throw new Error("AI returned too few questions.");

    while (questions.length < count) {
      const extra = fallbackQuestions.find(
        (q) => !questions.some((existing) => existing.question === q.question)
      );
      if (!extra) break;
      questions.push(extra);
    }

    return { questions, source: "ai", groundedIn };
  } catch (error: unknown) {
    console.warn("PERSONALIZED PREP AI FALLBACK:", error instanceof Error ? error.message : error);
    return {
      ...fallbackResult,
      warning: "AI generation unavailable; shown questions are derived from your saved JD report and vector chunks.",
    };
  }
}
