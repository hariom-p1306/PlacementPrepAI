import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { allowedUploadTypes, MAX_UPLOAD_BYTES } from "@/lib/upload-policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Local disk replacement for the S3/R2 presigned PUT step.
 * Used when STORAGE_PROVIDER=local (zero-cost development/demo).
 *
 * Security:
 * - Clerk auth required
 * - key must be scoped to users/{clerkUserId}/resumes/*
 * - same MIME allowlist + 5 MB cap as S3/R2
 * - path traversal blocked by allowlist + resolved-path prefix check
 */
export async function PUT(req: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized user." }, { status: 401 });
    }

    const key = new URL(req.url).searchParams.get("key") || "";
    const expectedPrefix = `users/${userId}/resumes/`;
    const objectName = key.slice(expectedPrefix.length);

    if (
      !key.startsWith(expectedPrefix) ||
      !objectName ||
      !/^[a-zA-Z0-9._-]+$/.test(objectName) ||
      objectName.includes("..")
    ) {
      return NextResponse.json({ error: "Invalid upload key." }, { status: 400 });
    }

    const fileType = req.headers.get("content-type") || "";
    if (!allowedUploadTypes.includes(fileType)) {
      return NextResponse.json(
        { error: "Only PDF, TXT, and DOCX files are allowed." },
        { status: 400 }
      );
    }

    const declaredLength = Number(req.headers.get("content-length") || "0");
    if (declaredLength > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Files must be 5 MB or smaller." },
        { status: 413 }
      );
    }

    const bytes = Buffer.from(await req.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Files must be 5 MB or smaller." },
        { status: 413 }
      );
    }

    const baseDir = path.resolve(
      process.cwd(),
      process.env.LOCAL_UPLOAD_DIR || ".data/uploads"
    );
    const targetPath = path.resolve(baseDir, key);
    if (!targetPath.startsWith(baseDir + path.sep)) {
      return NextResponse.json({ error: "Invalid upload path." }, { status: 400 });
    }

    await mkdir(path.dirname(targetPath), { recursive: true });
    await writeFile(targetPath, bytes);

    return NextResponse.json({ ok: true, key, storageProvider: "local" });
  } catch (error) {
    console.error("LOCAL upload error:", error);
    return NextResponse.json({ error: "Failed to save file locally." }, { status: 500 });
  }
}
