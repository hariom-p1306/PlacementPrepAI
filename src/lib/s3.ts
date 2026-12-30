import { S3Client } from "@aws-sdk/client-s3";

/**
 * Storage provider abstraction over the S3-compatible API.
 *
 * - STORAGE_PROVIDER=s3    (default) -> AWS S3 (original implementation unchanged)
 * - STORAGE_PROVIDER=r2              -> Cloudflare R2 (free tier; same SDK + presigner)
 * - STORAGE_PROVIDER=local           -> Local disk upload (zero billing, dev/demo only)
 *
 * Switching providers is an env-only change; no route/UI code needs to change.
 */
export type StorageProvider = "s3" | "r2" | "local";

export function getStorageProvider(): StorageProvider {
  const value = process.env.STORAGE_PROVIDER;
  if (value === "r2") return "r2";
  if (value === "local") return "local";
  return "s3";
}

type ResolvedStorageConfig = {
  provider: StorageProvider;
  region: string;
  bucketName: string;
  accessKeyId: string;
  secretAccessKey: string;
  endpoint?: string;
};

function resolveStorageConfig(): ResolvedStorageConfig {
  if (getStorageProvider() === "r2") {
    return {
      provider: "r2",
      region: "auto", // Required by AWS SDK v3, unused by R2
      bucketName: process.env.R2_BUCKET_NAME || "",
      accessKeyId: process.env.R2_ACCESS_KEY_ID || "",
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || "",
      endpoint: process.env.R2_ACCOUNT_ID
        ? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`
        : undefined,
    };
  }

  return {
    provider: "s3",
    region: process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "",
    bucketName: process.env.AWS_S3_BUCKET_NAME || "",
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || "",
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "",
  };
}

export const s3BucketName =
  getStorageProvider() === "r2"
    ? process.env.R2_BUCKET_NAME || ""
    : process.env.AWS_S3_BUCKET_NAME || "";

export function getS3ConfigError() {
  const provider = getStorageProvider();
  if (provider === "local") return null;

  const cfg = resolveStorageConfig();
  if (cfg.provider === "r2") {
    if (!cfg.endpoint) return "R2_ACCOUNT_ID is missing. Add R2_ACCOUNT_ID to .env.local.";
    if (!cfg.bucketName) return "R2_BUCKET_NAME is missing. Add R2_BUCKET_NAME to .env.local.";
    if (!cfg.accessKeyId || !cfg.secretAccessKey) {
      return "R2 credentials are missing. Add R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY to .env.local.";
    }
    return null;
  }

  // Original AWS S3 checks (unchanged)
  if (!cfg.region) return "AWS_REGION is missing. Add AWS_REGION to .env.local.";
  if (!cfg.bucketName) return "AWS_S3_BUCKET_NAME is missing. Add AWS_S3_BUCKET_NAME to .env.local.";
  if (!cfg.accessKeyId || !cfg.secretAccessKey) {
    return "AWS credentials are missing. Add AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY to .env.local.";
  }
  return null;
}

export function getS3Client() {
  const configError = getS3ConfigError();
  if (configError) throw new Error(configError);

  const cfg = resolveStorageConfig();
  return new S3Client({
    region: cfg.region,
    ...(cfg.endpoint ? { endpoint: cfg.endpoint } : {}),
    credentials: {
      accessKeyId: cfg.accessKeyId!,
      secretAccessKey: cfg.secretAccessKey!,
    },
  });
}
