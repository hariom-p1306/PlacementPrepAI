import { NextResponse } from "next/server";
import { writeFile, mkdir, rm } from "fs/promises";
import path from "path";
import os from "os";
import { exec } from "child_process";
import { promisify } from "util";
import crypto from "crypto";
import { auth } from "@clerk/nextjs/server";
import {
  rateLimit,
  rateLimitUnavailableResponse,
  tooManyRequestsResponse,
  configuredRateLimit,
} from "@/lib/rate-limit";
import { readJsonWithLimit } from "@/lib/request-body.mjs";

export const runtime = "nodejs";

const execAsync = promisify(exec);

function cleanCode(code: string) {
  return code
    .replace(/```java/g, "")
    .replace(/```ts/g, "")
    .replace(/```/g, "")
    .trim();
}

function removeDuplicateImports(finalCode: string) {
  const lines = finalCode.split("\n");
  const imports = new Set<string>();
  const normalLines: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();

    if (trimmed.startsWith("import ")) {
      imports.add(trimmed);
    } else {
      normalLines.push(line);
    }
  }

  return [...imports, "", ...normalLines].join("\n").trim();
}

type ExecError = {
  killed?: boolean;
  signal?: string;
  stderr?: string;
  stdout?: string;
  message?: string;
};

function getErrorOutput(error: unknown, fallback: string) {
  const err = error as ExecError | null | undefined;
  if (err?.killed || err?.signal === "SIGTERM") {
    return "Time Limit Exceeded: Your code took too long to run.";
  }

  return err?.stderr || err?.stdout || err?.message || fallback;
}

export async function POST(req: Request) {
  let tempDir = "";

  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const parsedBody = await readJsonWithLimit<Record<string, unknown>>(req, 64 * 1024);
    if (!parsedBody.success) {
      return NextResponse.json({ error: parsedBody.error }, { status: parsedBody.status });
    }
    const body = parsedBody.data;
    const { code, runnerCode } = body;

    if (!code || typeof code !== "string") {
      return NextResponse.json(
        { error: "Code is required." },
        { status: 400 }
      );
    }

    if (!runnerCode || typeof runnerCode !== "string") {
      return NextResponse.json(
        {
          error: "Runner Code is missing. Please generate a new DSA question.",
        },
        { status: 400 }
      );
    }

    const maxSourceLength = 24_000;
    if (code.length > maxSourceLength || runnerCode.length > maxSourceLength) {
      return NextResponse.json(
        { error: "Code and runner code must each be 24 KB or smaller." },
        { status: 413 }
      );
    }

    const limitResult = await rateLimit({
      key: `${userId}:run-code`,
      prefix: "compute-api",
      limit: configuredRateLimit("RATE_LIMIT_RUN_CODE_PER_MINUTE", 5),
      windowSeconds: 60,
    });
    if (limitResult.status === "unavailable") {
      return rateLimitUnavailableResponse(limitResult, {
        output: "Code execution is temporarily unavailable.",
        type: "service_unavailable",
      });
    }
    if (!limitResult.success) {
      return tooManyRequestsResponse(limitResult, {
        output: "Too many code executions. Please try again shortly.",
        type: "rate_limited",
      });
    }

    const cleanUserCode = cleanCode(code);
    const cleanRunnerCode = cleanCode(runnerCode);

    if (!cleanUserCode.includes("class Solution")) {
      return NextResponse.json(
        {
          output: "Your code must contain class Solution.",
          type: "compile_error",
        },
        { status: 200 }
      );
    }

    if (!cleanRunnerCode.includes("public class Main")) {
      return NextResponse.json(
        {
          output: "Runner Code must contain public class Main.",
          type: "compile_error",
        },
        { status: 200 }
      );
    }

    let finalCode = `
import java.util.*;

${cleanUserCode}

${cleanRunnerCode}
`;

    finalCode = removeDuplicateImports(finalCode);

    const uniqueId = crypto.randomUUID();
    tempDir = path.join(os.tmpdir(), `placementprep-${uniqueId}`);

    await mkdir(tempDir, { recursive: true });

    const javaFilePath = path.join(tempDir, "Main.java");

    await writeFile(javaFilePath, finalCode, "utf-8");

    // Compile Java code
    try {
      await execAsync("javac Main.java", {
        cwd: tempDir,
        timeout: 10000,
        maxBuffer: 1024 * 1024,
      });
    } catch (compileError: unknown) {
      return NextResponse.json({
        output: getErrorOutput(compileError, "Compilation failed."),
        type: "compile_error",
        finalCode,
      });
    }

    // Run Java code
    try {
      const { stdout, stderr } = await execAsync("java Main", {
        cwd: tempDir,
        timeout: 10000,
        maxBuffer: 1024 * 1024,
      });

      return NextResponse.json({
        output: stdout || stderr || "Code executed, but no output was produced.",
        type: "success",
        finalCode,
      });
    } catch (runError: unknown) {
      const err = runError as ExecError | null | undefined;
      return NextResponse.json({
        output: getErrorOutput(runError, "Runtime error occurred."),
        type: err?.killed ? "time_limit_exceeded" : "runtime_error",
        finalCode,
      });
    }
  } catch (error: unknown) {
    console.error("Local Java runner error:", error);
    const message = error instanceof Error ? error.message : undefined;

    return NextResponse.json(
      {
        error: message || "Something went wrong while running Java code.",
      },
      { status: 500 }
    );
  } finally {
    if (tempDir) {
      try {
        await rm(tempDir, { recursive: true, force: true });
      } catch {
        // Ignore cleanup error
      }
    }
  }
}
