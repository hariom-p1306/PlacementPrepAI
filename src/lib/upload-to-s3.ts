export async function uploadFileToS3(file: File) {
  const presignedRes = await fetch("/api/upload/presigned-url", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      fileName: file.name,
      fileType: file.type,
      fileSize: file.size,
    }),
  });

  const presignedText = await presignedRes.text();
  let presignedData: {
    uploadUrl?: string;
    key?: string;
    error?: string;
    storageProvider?: string;
  } = {};
  try {
    presignedData = JSON.parse(presignedText);
  } catch {
    console.error(
      "Presigned URL API returned non-JSON:",
      presignedRes.status,
      presignedText.slice(0, 300)
    );
  }

  if (!presignedRes.ok) {
    throw new Error(
      presignedData.error ||
        `Failed to create upload URL (HTTP ${presignedRes.status}).`
    );
  }

  if (!presignedData.uploadUrl || !presignedData.key) {
    throw new Error("Upload URL response is missing uploadUrl or key.");
  }

  const uploadRes = await fetch(presignedData.uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": file.type,
    },
    body: file,
  });

  if (!uploadRes.ok) {
    let s3ErrorDetail = "";
    try {
      const errorBody = await uploadRes.text();
      const codeMatch = errorBody.match(/<Code>([^<]+)<\/Code>/);
      const messageMatch = errorBody.match(/<Message>([^<]+)<\/Message>/);
      s3ErrorDetail = [codeMatch?.[1], messageMatch?.[1]]
        .filter(Boolean)
        .join(": ");
      if (!s3ErrorDetail) s3ErrorDetail = errorBody.slice(0, 200);
    } catch {
      // S3 error body may be unavailable (e.g. blocked by CORS).
    }
    const providerLabel =
      presignedData.storageProvider === "local"
        ? "local storage"
        : presignedData.storageProvider === "r2"
          ? "Cloudflare R2"
          : "AWS S3";
    console.error(`${providerLabel} PUT failed:`, uploadRes.status, s3ErrorDetail);
    throw new Error(
      `Failed to upload file to ${providerLabel} (${uploadRes.status}${
        s3ErrorDetail ? ` - ${s3ErrorDetail}` : ""
      }).`
    );
  }

  return presignedData.key as string;
}
