import { createHash } from "node:crypto";
import path from "node:path";
import { tokenize } from "@/lib/rag";

/**
 * Embedding provider adapter. All providers emit 768-d vectors to match
 * `vector(768)` in DocumentChunk.
 *
 * - local (default): real semantic embeddings running ONNX locally via
 *   Transformers.js (`Xenova/multi-qa-mpnet-base-dot-v1`, 768-d, q8 ~105 MB).
 *   Zero API key, zero external server; model downloads once on first use.
 * - ollama: real local semantic embeddings via `nomic-embed-text` (768-d, free).
 * - openai: production semantic embeddings (`text-embedding-3-small`, 768-d).
 * - hash: deterministic offline 768-d hashed token/bigram vector. NOT semantic;
 *   useful for CI/dev or when no semantic provider is reachable.
 */
export type EmbeddingProvider = "local" | "ollama" | "openai" | "hash";
export const EMBEDDING_DIM = 768;

export type EmbeddingResult = {
  vectors: number[][];
  provider: EmbeddingProvider;
  effectiveProvider: EmbeddingProvider;
  degraded: boolean;
  reason?: string;
};

type LocalExtractor = (
  texts: string[],
  options?: { pooling?: "mean" | "none"; normalize?: boolean }
) => Promise<{ dims?: number[]; data?: Float32Array | number[] }>;

const globalForEmbeddings = globalThis as typeof globalThis & {
  __ppaiLocalExtractor?: Promise<LocalExtractor>;
};

export function getEmbeddingProvider(): EmbeddingProvider {
  const value = process.env.EMBEDDING_PROVIDER;
  if (value === "local" || value === "ollama" || value === "openai" || value === "hash") {
    return value;
  }
  return "local";
}

function hashEmbedding(text: string): number[] {
  const vec = new Array<number>(EMBEDDING_DIM).fill(0);
  const tokens = tokenize(text);

  const features: string[] = [...tokens];
  for (let i = 0; i < tokens.length - 1; i++) {
    features.push(`${tokens[i]}_${tokens[i + 1]}`);
  }

  for (const feature of features) {
    const digest = createHash("sha256").update(feature).digest();
    const idx = digest.readUInt32BE(0) % EMBEDDING_DIM;
    const sign = digest[4] % 2 === 0 ? 1 : -1;
    vec[idx] += sign;
  }

  let norm = 0;
  for (const v of vec) norm += v * v;
  norm = Math.sqrt(norm);
  if (norm === 0) {
    vec[0] = 1;
    return vec;
  }
  return vec.map((v) => v / norm);
}

async function getLocalExtractor(): Promise<LocalExtractor> {
  if (!globalForEmbeddings.__ppaiLocalExtractor) {
    globalForEmbeddings.__ppaiLocalExtractor = (async () => {
      const { pipeline, env } = await import("@huggingface/transformers");
      env.allowLocalModels = true;
      env.allowRemoteModels = true;
      // Cache model inside gitignored .data/models (no global home pollution).
      env.cacheDir = path.join(process.cwd(), ".data", "models");
      const model = process.env.LOCAL_EMBED_MODEL || "Xenova/multi-qa-mpnet-base-dot-v1";
      const dtype = (process.env.LOCAL_EMBED_DTYPE || "q8") as "q8" | "fp32" | "q4";
      const extractor = await pipeline("feature-extraction", model, { dtype });
      return extractor as unknown as LocalExtractor;
    })().catch((error: unknown) => {
      globalForEmbeddings.__ppaiLocalExtractor = undefined;
      throw error;
    });
  }
  return globalForEmbeddings.__ppaiLocalExtractor;
}

function normalizeVectors(data: number[], dims: number[] | undefined, count: number): number[][] {
  if (dims && dims.length === 2 && dims[0] === count) {
    const width = dims[1];
    const out: number[][] = [];
    for (let i = 0; i < count; i++) {
      const slice = data.slice(i * width, (i + 1) * width);
      let norm = 0;
      for (const v of slice) norm += v * v;
      norm = Math.sqrt(norm) || 1;
      out.push(slice.map((v) => v / norm));
    }
    return out;
  }
  if (dims && dims.length === 3 && dims[0] === count) {
    const [, seq, width] = dims;
    const out: number[][] = [];
    for (let i = 0; i < count; i++) {
      const vec = new Array<number>(width).fill(0);
      for (let s = 0; s < seq; s++) {
        const offset = (i * seq + s) * width;
        for (let d = 0; d < width; d++) vec[d] += data[offset + d] / seq;
      }
      let norm = 0;
      for (const v of vec) norm += v * v;
      norm = Math.sqrt(norm) || 1;
      out.push(vec.map((v) => v / norm));
    }
    return out;
  }
  throw new Error(`Unexpected embedding tensor dims: ${JSON.stringify(dims)} for ${count} inputs.`);
}

async function requestLocal(texts: string[]): Promise<number[][]> {
  const extractor = await getLocalExtractor();
  const output = await extractor(texts, { pooling: "mean", normalize: true });
  const data = Array.from(output.data || []);
  return normalizeVectors(data, output.dims, texts.length);
}

async function requestOllama(texts: string[]): Promise<number[][]> {
  const baseUrl = (process.env.OLLAMA_BASE_URL || "http://localhost:11434").replace(/\/$/, "");
  const model = process.env.OLLAMA_EMBED_MODEL || "nomic-embed-text";
  const res = await fetch(`${baseUrl}/api/embed`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, input: texts }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Ollama embed HTTP ${res.status}`);
  const data = (await res.json()) as { embeddings?: number[][] };
  if (!Array.isArray(data.embeddings) || data.embeddings.length !== texts.length) {
    throw new Error("Ollama returned an invalid embeddings array.");
  }
  return data.embeddings;
}

async function requestOpenAi(texts: string[]): Promise<number[][]> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is missing.");
  const model = process.env.OPENAI_EMBED_MODEL || "text-embedding-3-small";
  const res = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ model, input: texts, dimensions: EMBEDDING_DIM }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`OpenAI embeddings HTTP ${res.status}`);
  const data = (await res.json()) as { data?: Array<{ index: number; embedding: number[] }> };
  if (!Array.isArray(data.data)) throw new Error("OpenAI returned an invalid embeddings array.");
  return data.data
    .sort((a, b) => a.index - b.index)
    .map((item) => item.embedding);
}

function assertDimensions(vectors: number[][]) {
  for (const vec of vectors) {
    if (vec.length !== EMBEDDING_DIM) {
      throw new Error(`Expected ${EMBEDDING_DIM}-d embeddings, got ${vec.length}-d.`);
    }
  }
}

export async function embedTexts(texts: string[]): Promise<EmbeddingResult> {
  const provider = getEmbeddingProvider();
  if (provider === "hash") {
    return {
      vectors: texts.map(hashEmbedding),
      provider,
      effectiveProvider: "hash",
      degraded: false,
    };
  }

  try {
    const vectors =
      provider === "local"
        ? await requestLocal(texts)
        : provider === "ollama"
          ? await requestOllama(texts)
          : await requestOpenAi(texts);
    assertDimensions(vectors);
    return { vectors, provider, effectiveProvider: provider, degraded: false };
  } catch (error: unknown) {
    const reason = error instanceof Error ? error.message : "Embedding provider failed.";
    console.warn(`EMBEDDING PROVIDER FALLBACK (${provider} -> hash):`, reason);
    return {
      vectors: texts.map(hashEmbedding),
      provider,
      effectiveProvider: "hash",
      degraded: true,
      reason,
    };
  }
}

export async function embedQuery(query: string, effectiveProvider?: EmbeddingProvider) {
  // Query embedding MUST match the vector space of the stored chunks.
  if (effectiveProvider === "hash") {
    return hashEmbedding(query);
  }
  const result = await embedTexts([query]);
  return result.vectors[0];
}

/** Formats a dense vector as a pgvector literal for $executeRaw / $queryRaw casts. */
export function toVectorLiteral(vec: number[]) {
  return `[${vec.map((n) => Number(n.toFixed(6))).join(",")}]`;
}
