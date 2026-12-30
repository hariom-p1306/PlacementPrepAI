
import { NextResponse } from "next/server";
import axios from "axios";
import { DSA_QUESTIONS } from "@/data/dsaQuestions";
import { getCurrentDbUserId } from "@/lib/user";

import {
  createInterviewSession,
  getUsedQuestions,
} from "@/lib/interview-history";

import {
  rateLimit,
  rateLimitUnavailableResponse,
  tooManyRequestsResponse,
  configuredRateLimit,
} from "@/lib/rate-limit";

import { readJsonWithLimit } from "@/lib/request-body.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fallbackQuestions: Record<string, Record<string, string[]>> = {
  HR: {
    Easy: [
      "Tell me about yourself.",
      "What are your strengths and weaknesses?",
      "Why should we hire you?",
      "What are your career goals?",
    ],
    Medium: [
      "Tell me about a challenge you faced during a project and how you handled it.",
      "How do you manage pressure during deadlines?",
      "Describe a situation where you worked in a team.",
      "How do you handle feedback from seniors or mentors?",
    ],
    Hard: [
      "If your team member is not contributing properly, how would you handle the situation?",
      "Describe a time when you learned from failure.",
      "How would you handle a conflict with a teammate during a project?",
      "If you are given a task you do not know, how will you approach it?",
    ],
  },
  DBMS: {
    Easy: [
      "What is a primary key in DBMS?",
      "What is normalization in DBMS?",
      "What is the difference between primary key and foreign key?",
      "What is a table in a database?",
    ],
    Medium: [
      "What is the difference between INNER JOIN and LEFT JOIN?",
      "Why do we use indexing in a database?",
      "What are ACID properties in DBMS?",
      "What is the difference between DELETE, DROP, and TRUNCATE?",
    ],
    Hard: [
      "How would you design tables for a student course registration system?",
      "When can indexing slow down database performance?",
      "How would you prevent duplicate records in a database table?",
      "How would you handle transactions in an online payment system?",
    ],
  },
  OOPS: {
    Easy: [
      "What is the difference between a class and an object?",
      "What is inheritance in OOPS?",
      "What is encapsulation?",
      "What is polymorphism?",
    ],
    Medium: [
      "What is the difference between method overloading and method overriding?",
      "What is the difference between abstraction and encapsulation?",
      "What is the difference between interface and abstract class?",
      "Why do we use constructors in OOPS?",
    ],
    Hard: [
      "How would you use inheritance in a real-world project?",
      "Why is polymorphism useful in software development?",
      "How would you design an OOPS model for an online booking system?",
      "How does abstraction help in building large applications?",
    ],
  },
};

function normalizeInterviewType(type: unknown) {
  const value = String(type || "").trim().toUpperCase();

  if (value === "DSA") return "DSA";
  if (value === "HR") return "HR";
  if (value === "DBMS") return "DBMS";
  if (value === "OOPS" || value === "OOP") return "OOPS";

  return value || "GENERAL";
}

function normalizeDifficulty(difficulty: unknown) {
  const value = String(difficulty || "").trim().toLowerCase();

  if (value === "medium") return "Medium";
  if (value === "hard") return "Hard";

  return "Easy";
}

function getRandomItem<T>(items: T[]) {
  return items[Math.floor(Math.random() * items.length)];
}

function cleanQuestion(text: string) {
  return String(text || "")
    .replace(/```/g, "")
    .replace(/^Question:\s*/i, "")
    .replace(/^\d+\.\s*/, "")
    .replace(/^[-*]\s*/, "")
    .trim();
}

function getFallbackQuestion(
  interviewType: string,
  difficulty: string
): string {
  const questions =
    fallbackQuestions[interviewType]?.[difficulty] ||
    fallbackQuestions[interviewType]?.Easy ||
    ["Tell me about yourself."];

  return getRandomItem(questions);
}

function getNonRepeatedDsaQuestion({
  topic,
  difficulty,
  usedQuestions,
}: {
  topic: string;
  difficulty: string;
  usedQuestions: string[];
}) {
  const filteredQuestions = DSA_QUESTIONS.filter(
    (q) => q.topic === topic && q.difficulty === difficulty
  );

  if (filteredQuestions.length === 0) {
    return null;
  }

  const freshQuestions = filteredQuestions.filter(
    (q) => !usedQuestions.includes(q.question)
  );

  if (freshQuestions.length > 0) {
    return getRandomItem(freshQuestions);
  }

  return getRandomItem(filteredQuestions);
}

function buildSystemPrompt({
  interviewType,
  topic,
  difficulty,
  usedQuestions,
}: {
  interviewType: string;
  topic: string;
  difficulty: string;
  usedQuestions: string[];
}) {
  const usedQuestionText =
    usedQuestions.length > 0
      ? usedQuestions.map((q, index) => `${index + 1}. ${q}`).join("\n")
      : "No previous questions.";

  return `
You are a friendly and professional placement interviewer for Indian engineering students.

Your task is to generate ONLY ONE interview question for a fresher-level mock interview.

Interview Type: ${interviewType}
Topic: ${topic || "General"}
Difficulty: ${difficulty}

Previously asked questions for this same user/type/topic/difficulty:
${usedQuestionText}

NO-REPEAT RULE:
- Do not generate any question that is same or very similar to previously asked questions.
- If previous questions exist, generate a fresh question with different wording and focus.
- Avoid repeating the same concept again if possible.

STRICT OUTPUT RULES:
- Return only one question.
- Do not include the answer.
- Do not include hints.
- Do not include explanation.
- Do not use markdown.
- Do not use bullet points.
- Do not use numbering.
- Keep the question short, clear, and easy to understand.
- The question should sound like a real campus placement interview question.

DIFFICULTY RULES:
If difficulty is Easy:
- Ask basic definition-based or simple concept questions.

If difficulty is Medium:
- Ask concept + explanation based questions.

If difficulty is Hard:
- Ask scenario-based or application-based questions.
- Still keep it fresher-friendly.

FOR HR:
Generate one HR interview question.
Focus on introduction, strengths, weaknesses, goals, projects, teamwork, challenges, internship, learning mindset, communication.

FOR DBMS:
Generate one DBMS question.
Focus on keys, normalization, joins, indexing, transactions, ACID, constraints, SQL basics.

FOR OOPS:
Generate one OOPS question.
Focus on class, object, inheritance, polymorphism, encapsulation, abstraction, constructor, overloading, overriding, interface, abstract class.

IMPORTANT:
- If Interview Type is HR, generate only HR question.
- If Interview Type is DBMS, generate only DBMS question.
- If Interview Type is OOPS, generate only OOPS question.
- Do not mix topics.
- Do not ask coding questions for HR, DBMS, or OOPS.
`;
}

function getErrorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    return (
      error.response?.data?.error ||
      error.response?.data?.message ||
      error.message ||
      "Axios request failed."
    );
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Unknown error occurred.";
}

export async function POST(req: Request) {
  const requestStartedAt = performance.now();
  const timings: Record<string, number> = {};

  const logGenerateTiming = (source: string) => {
    console.info("[INTERVIEW GENERATE TIMING]", {
      ...timings,
      source,
      totalMs: Number(
        (performance.now() - requestStartedAt).toFixed(2)
      ),
    });
  };

  try {
    // 1. Request body parsing
    const bodyStartedAt = performance.now();

    const parsedBody = await readJsonWithLimit<Record<string, unknown>>(
      req,
      8 * 1024
    );

    timings.bodyMs = Number(
      (performance.now() - bodyStartedAt).toFixed(2)
    );

    if (!parsedBody.success) {
      logGenerateTiming("invalid_request");

      return NextResponse.json(
        { error: parsedBody.error },
        { status: parsedBody.status }
      );
    }

    const body = parsedBody.data;

    const interviewType = normalizeInterviewType(body.interviewType);
    const topic = String(body.topic || "General").trim();
    const difficulty = normalizeDifficulty(body.difficulty);

    if (!interviewType || typeof interviewType !== "string") {
      logGenerateTiming("invalid_interview_type");

      return NextResponse.json(
        { error: "Interview type is required." },
        { status: 400 }
      );
    }

    // 2. Authentication + database user lookup
    const authStartedAt = performance.now();

    const dbUser = await getCurrentDbUserId();

    timings.authDbMs = Number(
      (performance.now() - authStartedAt).toFixed(2)
    );

    if (!dbUser) {
      logGenerateTiming("unauthorized");

      return NextResponse.json(
        { error: "Unauthorized. Please login first." },
        { status: 401 }
      );
    }

    // 3. Redis rate limiting
    const redisStartedAt = performance.now();

    const limitResult = await rateLimit({
      key: `${dbUser.id}:interview-generate`,
      prefix: "ai-api",
      limit: configuredRateLimit(
        "RATE_LIMIT_INTERVIEW_GENERATE_PER_MINUTE",
        10
      ),
      windowSeconds: 60,
    });

    timings.redisMs = Number(
      (performance.now() - redisStartedAt).toFixed(2)
    );

    if (limitResult.status === "unavailable") {
      logGenerateTiming("rate_limit_unavailable");
      return rateLimitUnavailableResponse(limitResult);
    }

    if (!limitResult.success) {
      logGenerateTiming("rate_limited");
      return tooManyRequestsResponse(limitResult);
    }

    const selectedTopic = interviewType === "DSA" ? topic || "Array" : topic;
    const selectedDifficulty = difficulty || "Easy";

    // 4. Database operations in parallel
    const databaseStartedAt = performance.now();

    const [usedQuestions, session] = await Promise.all([
      getUsedQuestions({
        userId: dbUser.id,
        interviewType,
        topic: selectedTopic,
        difficulty: selectedDifficulty,
      }),
      createInterviewSession({
        userId: dbUser.id,
        interviewType,
        topic: selectedTopic,
        difficulty: selectedDifficulty,
      }),
    ]);

    timings.databaseMs = Number(
      (performance.now() - databaseStartedAt).toFixed(2)
    );

    // 5. DSA question generation (local question bank)
    if (interviewType === "DSA") {
      const generationStartedAt = performance.now();

      const selectedQuestion = getNonRepeatedDsaQuestion({
        topic: selectedTopic,
        difficulty: selectedDifficulty,
        usedQuestions,
      });

      timings.generationMs = Number(
        (performance.now() - generationStartedAt).toFixed(2)
      );

      if (!selectedQuestion) {
        logGenerateTiming("dsa_question_not_found");

        return NextResponse.json(
          {
            error: `No DSA question found for ${selectedTopic} - ${selectedDifficulty}.`,
          },
          { status: 404 }
        );
      }

      logGenerateTiming("question_bank");

      return NextResponse.json({
        sessionId: session.id,
        question: selectedQuestion.question,
        source: "question_bank",
        interviewType,
        topic: selectedTopic,
        difficulty: selectedDifficulty,
      });
    }

    // 6. Fallback when Groq API key is unavailable
    if (!process.env.GROQ_API_KEY) {
      const fallbackQuestion = getFallbackQuestion(
        interviewType,
        selectedDifficulty
      );

      logGenerateTiming("fallback_no_api_key");

      return NextResponse.json({
        sessionId: session.id,
        question: fallbackQuestion,
        source: "fallback",
        interviewType,
        topic: selectedTopic,
        difficulty: selectedDifficulty,
      });
    }

    // 7. Groq AI generation
    const groqStartedAt = performance.now();

    const response = await axios.post(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        model: "openai/gpt-oss-20b",
        messages: [
          {
            role: "system",
            content: buildSystemPrompt({
              interviewType,
              topic: selectedTopic,
              difficulty: selectedDifficulty,
              usedQuestions,
            }),
          },
          {
            role: "user",
            content: `
Generate one ${selectedDifficulty} level ${interviewType} interview question.

Topic: ${selectedTopic || "General"}

Previously asked questions:
${
  usedQuestions.length > 0
    ? usedQuestions
        .map((q: string, index: number) => `${index + 1}. ${q}`)
        .join("\n")
    : "No previous questions."
}

Remember:
- Return only the question.
- Keep it clear and fresher-friendly.
- Do not repeat or slightly rephrase previous questions.
`,
          },
        ],
        temperature: 0.5,
        max_tokens: 100,
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
          "Content-Type": "application/json",
        },
        timeout: 15000,
      }
    );

    timings.groqMs = Number(
      (performance.now() - groqStartedAt).toFixed(2)
    );
    console.info("[GROQ RESPONSE DEBUG]", {
  model: response.data.model,
  finishReason: response.data.choices?.[0]?.finish_reason,
  contentType: typeof response.data.choices?.[0]?.message?.content,
  contentLength:
    response.data.choices?.[0]?.message?.content?.length ?? 0,
  usage: response.data.usage,
});
    const aiQuestion = cleanQuestion(
      response.data.choices?.[0]?.message?.content
    );

    if (!aiQuestion) {
      const fallbackQuestion = getFallbackQuestion(
        interviewType,
        selectedDifficulty
      );

      logGenerateTiming("fallback_empty_ai_response");

      return NextResponse.json({
        sessionId: session.id,
        question: fallbackQuestion,
        source: "fallback",
        interviewType,
        topic: selectedTopic,
        difficulty: selectedDifficulty,
      });
    }

    logGenerateTiming("ai");

    return NextResponse.json({
      sessionId: session.id,
      question: aiQuestion,
      source: "ai",
      interviewType,
      topic: selectedTopic,
      difficulty: selectedDifficulty,
    });
  } catch (error: unknown) {
    const errorMessage = getErrorMessage(error);

    console.error("INTERVIEW GENERATE ERROR:", errorMessage);

    logGenerateTiming("error");

    const setupMessage = !process.env.DATABASE_URL
      ? "Database is not configured. Set DATABASE_URL in .env.local, then restart the dev server."
      : /P1001|Can't reach database server/i.test(errorMessage)
        ? "Cannot connect to PostgreSQL. Start the database with `docker compose up -d postgres`, then restart the dev server."
        : "Could not start the interview. Check the server terminal for the underlying error.";

    return NextResponse.json(
      {
        error: setupMessage,
      },
      { status: 503 }
    );
  }
}
