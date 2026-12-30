export type TextChunk = {
  id: string;
  source: "resume" | "jd";
  text: string;
  score?: number;
};

const STOP_WORDS = new Set([
  "a","an","the","and","or","to","for","of","in","on","with","by","at","is","are","was","were","be","as",
  "this","that","it","from","you","your","we","our","will","can","have","has","had","i","me","my","their",
  "they","them","he","she","his","her","us","do","does","did","should","would","could","may","might","etc"
]);

export function cleanText(input: string) {
  return String(input || "")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function chunkText(text: string, opts?: { maxChars?: number; overlap?: number; source?: "resume" | "jd" }) {
  const maxChars = opts?.maxChars ?? 900;
  const overlap = opts?.overlap ?? 120;
  const source = opts?.source ?? "resume";
  const cleaned = cleanText(text);
  if (!cleaned) return [] as TextChunk[];

  // Split by paragraphs/lines first, then pack into chunks.
  const parts = cleaned
    .split(/\n{2,}|\n(?=[-•*\d]|[A-Z][A-Za-z ]{2,}:)/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";

  for (const part of parts) {
    if (!current) {
      current = part;
      continue;
    }
    if ((current + "\n\n" + part).length <= maxChars) {
      current += "\n\n" + part;
    } else {
      chunks.push(current);
      // overlap from end of previous chunk
      const tail = current.slice(Math.max(0, current.length - overlap));
      current = (tail + "\n" + part).trim();
      while (current.length > maxChars) {
        chunks.push(current.slice(0, maxChars));
        current = current.slice(Math.max(0, maxChars - overlap));
      }
    }
  }
  if (current) chunks.push(current);

  return chunks.map((textChunk, index) => ({
    id: `${source}-${index + 1}`,
    source,
    text: textChunk.trim(),
  }));
}

export function tokenize(text: string) {
  return cleanText(text)
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s]/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

export function extractKeywords(text: string, limit = 20) {
  const freq = new Map<string, number>();
  for (const token of tokenize(text)) {
    freq.set(token, (freq.get(token) || 0) + 1);
  }
  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([token]) => token);
}

export function scoreChunk(query: string, chunkTextValue: string) {
  const queryTokens = new Set(tokenize(query));
  if (queryTokens.size === 0) return 0;
  const chunkTokens = tokenize(chunkTextValue);
  if (chunkTokens.length === 0) return 0;

  let overlapCount = 0;
  const seen = new Set<string>();
  for (const token of chunkTokens) {
    if (queryTokens.has(token) && !seen.has(token)) {
      overlapCount += 1;
      seen.add(token);
    }
  }

  // Basic lexical relevance score (overlap ratio + small density bonus)
  const overlapRatio = overlapCount / queryTokens.size;
  const density = overlapCount / Math.sqrt(chunkTokens.length);
  return overlapRatio * 0.8 + density * 0.2;
}

export function retrieveRelevantChunks(params: {
  query: string;
  chunks: TextChunk[];
  topK?: number;
  minScore?: number;
}) {
  const { query, chunks, topK = 5, minScore = 0.01 } = params;
  return chunks
    .map((chunk) => ({ ...chunk, score: scoreChunk(query, chunk.text) }))
    .filter((chunk) => (chunk.score || 0) >= minScore)
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .slice(0, topK);
}

export function buildContextBlock(chunks: TextChunk[], label: string) {
  if (!chunks.length) return `${label}: (no relevant chunks found)`;
  return chunks
    .map((chunk, i) => `[${label} Chunk ${i + 1} | ${chunk.id} | score=${(chunk.score || 0).toFixed(3)}]\n${chunk.text}`)
    .join("\n\n");
}
