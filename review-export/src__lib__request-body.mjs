/**
 * Read JSON incrementally so oversized requests are rejected before parsing.
 * @template T
 * @param {Request} request
 * @param {number} maxBytes
 * @returns {Promise<{success: true, data: T} | {success: false, status: 400 | 413, error: string}>}
 */
export async function readJsonWithLimit(request, maxBytes) {
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return { success: false, status: 413, error: "Request body is too large." };
  }

  if (!request.body) {
    return { success: false, status: 400, error: "A JSON request body is required." };
  }

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        return { success: false, status: 413, error: "Request body is too large." };
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return { success: true, data: JSON.parse(text) };
  } catch {
    return { success: false, status: 400, error: "Request body must be valid JSON." };
  } finally {
    reader.releaseLock();
  }
}

