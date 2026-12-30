/** Shared upload validation policy across storage providers (S3, R2, local). */
export const allowedUploadTypes = [
  "application/pdf",
  "text/plain",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export function sanitizeUploadFileName(fileName: string) {
  return fileName.slice(0, 180).replace(/[^a-zA-Z0-9._-]/g, "_");
}

export function buildResumeObjectKey(userId: string, fileName: string) {
  return `users/${userId}/resumes/${Date.now()}-${sanitizeUploadFileName(fileName)}`;
}
