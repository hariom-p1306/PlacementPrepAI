import { NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { auth } from "@clerk/nextjs/server";
import { s3BucketName, s3Client } from "@/lib/s3";
import {
  rateLimit,
  rateLimitUnavailableResponse,
  tooManyRequestsResponse,
  configuredRateLimit,
} from "@/lib/rate-limit";
import { readJsonWithLimit } from "@/lib/request-body";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const allowedTypes = [
  "application/pdf",
  "text/plain",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

export async function POST(req: Request) {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorized user." },
        { status: 401 }
      );
    }

    const parsedBody = await readJsonWithLimit<Record<string, unknown>>(req, 4096);
    if (!parsedBody.success) {
      return NextResponse.json({ error: parsedBody.error }, { status: parsedBody.status });
    }
    const { fileName, fileType, fileSize } = parsedBody.data;

    if (
      typeof fileName !== "string" ||
      typeof fileType !== "string" ||
      typeof fileSize !== "number" ||
      !Number.isSafeInteger(fileSize) ||
      fileSize < 1
    ) {
      return NextResponse.json(
        { error: "fileName, fileType, and fileSize are required." },
        { status: 400 }
      );
    }

    const maxFileSize = 5 * 1024 * 1024;
    if (fileSize > maxFileSize) {
      return NextResponse.json(
        { error: "Files must be 5 MB or smaller." },
        { status: 413 }
      );
    }

    if (!allowedTypes.includes(fileType)) {
      return NextResponse.json(
        { error: "Only PDF, TXT, and DOCX files are allowed." },
        { status: 400 }
      );
    }

    const limitResult = await rateLimit({
      key: `${userId}:presigned-url`,
      prefix: "upload-api",
      limit: configuredRateLimit("RATE_LIMIT_PRESIGNED_URLS_PER_10_MINUTES", 10),
      windowSeconds: 600,
    });
    if (limitResult.status === "unavailable") {
      return rateLimitUnavailableResponse(limitResult);
    }
    if (!limitResult.success) {
      return tooManyRequestsResponse(limitResult);
    }

    const safeFileName = fileName
      .slice(0, 180)
      .replace(/[^a-zA-Z0-9._-]/g, "_");

    const key = `users/${userId}/resumes/${Date.now()}-${safeFileName}`;

    const command = new PutObjectCommand({
      Bucket: s3BucketName,
      Key: key,
      ContentType: fileType,
      ContentLength: fileSize,
    });

    const uploadUrl = await getSignedUrl(s3Client, command, {
      expiresIn: 60,
    });

    return NextResponse.json({
      uploadUrl,
      key,
    });
  } catch (error) {
    console.error("S3 presigned URL error:", error);

    return NextResponse.json(
      { error: "Failed to create upload URL." },
      { status: 500 }
    );
  }
}

