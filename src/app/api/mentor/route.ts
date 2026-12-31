import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import axios from "axios";
import { prisma } from "@/lib/prisma";
import {
  rateLimit,
  rateLimitUnavailableResponse,
  tooManyRequestsResponse,
  configuredRateLimit,
} from "@/lib/rate-limit";
import { readJsonWithLimit } from "@/lib/request-body.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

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

function getFallbackReply(message: string) {
  return `I could not connect to the AI service right now, but here is a useful direction:

For your question: "${message}"

Start by breaking it into three parts:
1. What is the main goal?
2. What skills or concepts are required?
3. What small action can you take today?

For placement preparation, focus daily on DSA, project explanation, CS fundamentals, resume improvement, and communication practice.`;
}

export async function POST(req: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json(
        { reply: "Please sign in to use the AI mentor." },
        { status: 401 }
      );
    }

    const limitResult = await rateLimit({
      key: `${userId}:mentor`,
      prefix: "ai-api",
      limit: configuredRateLimit("RATE_LIMIT_MENTOR_PER_MINUTE", 10),
      windowSeconds: 60,
    });

    if (limitResult.status === "unavailable") {
      return rateLimitUnavailableResponse(limitResult);
    }

    if (!limitResult.success) {
      return tooManyRequestsResponse(limitResult, {
        reply: "Too many requests. Please try again shortly.",
      });
    }

    const parsedBody = await readJsonWithLimit<Record<string, unknown>>(req, 16 * 1024);
    if (!parsedBody.success) {
      return NextResponse.json({ reply: parsedBody.error }, { status: parsedBody.status });
    }
    const { message, history } = parsedBody.data;

    if (!message || typeof message !== "string") {
      return NextResponse.json(
        { reply: "Please ask a valid question." },
        { status: 400 }
      );
    }

    if (message.length > 12000) {
      return NextResponse.json(
        { reply: "Please keep your message under 12,000 characters." },
        { status: 413 }
      );
    }

    if (!process.env.GROQ_API_KEY) {
      return NextResponse.json(
        { reply: getFallbackReply(message) },
        { status: 200 }
      );
    }

    const chatHistory = Array.isArray(history)
      ? history
          .slice(-10)
          .filter(
            (item): item is { role: string; content: string } =>
              Boolean(item) &&
              typeof item === "object" &&
              typeof (item as { role?: unknown }).role === "string" &&
              typeof (item as { content?: unknown }).content === "string"
          )
          .map((item) => ({
            role: item.role === "user" ? ("user" as const) : ("assistant" as const),
            content: item.content.slice(0, 2000),
          }))
      : [];

    let profileContext = "";
    try {
      const latestResume = await prisma.resumeAnalysis.findFirst({
        where: { user: { clerkId: userId } },
        orderBy: { createdAt: "desc" },
        select: { targetRole: true, atsScore: true, missingSkills: true },
      });
      if (latestResume) {
        profileContext = `\nStudent Profile Context:\n- Target Role: ${latestResume.targetRole}\n- Latest Resume ATS Score: ${latestResume.atsScore}/100\n- Missing Skills: ${latestResume.missingSkills.slice(0, 8).join(", ") || "None noted"}\nUse this context naturally when relevant.`;
      }
    } catch {
      // Non-blocking: continue without profile context if DB is unavailable.
    }

    const response = await axios.post(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        model: "openai/gpt-oss-20b",
        messages: [
          {
            role: "system",
            content: `
You are PlacementPrep AI Mentor.

You help Indian engineering students prepare for placements, internships, SDE roles, DSA, projects, resume, HR interviews, and communication.

Rules:
- Be practical, friendly, and clear.
- Give step-by-step guidance.
- Keep answers useful for college students.
- Remember the ongoing conversation and answer follow-up questions naturally.
- If user asks about DSA, explain approach and practice plan.
- If user asks about projects, suggest recruiter-friendly improvements.
- If user asks about resume, suggest strong bullet points and missing skills.
- If user asks about interview, give sample answer structure.
- Avoid very long theory unless needed.
- Use simple language.${profileContext}
`,
          },
          ...chatHistory,
          ...(chatHistory.length > 0 &&
          chatHistory[chatHistory.length - 1]?.role === "user" &&
          chatHistory[chatHistory.length - 1]?.content === message
            ? []
            : [{ role: "user" as const, content: message }]),
        ],
        temperature: 0.4,
        max_tokens: 800,
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
          "Content-Type": "application/json",
        },
        timeout: 20000,
      }
    );

    const reply =
      response.data.choices?.[0]?.message?.content ||
      "I could not generate a response. Please try again.";

    return NextResponse.json({ reply }, { status: 200 });
  } catch (error: unknown) {
    console.error("MENTOR API ERROR:", getErrorMessage(error));

    return NextResponse.json(
      {
        reply:
          "Something went wrong while contacting the AI mentor. Please try again.",
      },
      { status: 200 }
    );
  }
}
