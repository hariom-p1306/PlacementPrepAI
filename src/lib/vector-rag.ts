import { createHash, randomUUID } from "node:crypto";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  embedQuery,
  embedTexts,
  toVectorLiteral,
  type EmbeddingProvider,
  type EmbeddingResult,
} from "@/lib/embeddings";
import { cleanText, extractKeywords, scoreChunk, type TextChunk } from "@/lib/rag";
import { rrfFuse } from "@/lib/rag-metrics.mjs";
import { rerankPassages } from "@/lib/reranker";

export type VectorChunkRow = {
  id: string;
  content: string;
  chunkIndex: number;
  sourceId: string;
  similarity: number;
};

export type HybridContext = {
  used: boolean;
  method: string;
  embeddingProvider: string;
  embeddingEffectiveProvider: string;
  embeddingDegraded: boolean;
  embeddingReason?: string;
  /** True when the local cross-encoder reranker scored the candidate pairs. */
  rerankUsed: boolean;
  rerankReason?: string;
  resumeChunks: TextChunk[];
  jdChunks: TextChunk[];
  resumeSourceId: string;
  jdSourceId: string;
  chunksStored: number;
  error?: string;
};

export type RetrievalResult = {
  chunks: TextChunk[];
  rerankUsed: boolean;
  rerankReason?: string;
};

/** Deterministic content hash so re-submitting the same resume/JD replaces chunks idempotently. */
export function sourceIdFor(text: string) {
  return createHash("sha256")
    .update(cleanText(text))
    .digest("hex")
    .slice(0, 32);
}

/**
 * Selective LangChain integration: use RecursiveCharacterTextSplitter for the
 * RAG pipeline while keeping simple existing routes as plain SDK calls.
 */
export async function chunkWithLangChain(
  text: string,
  opts: { source: "resume" | "jd"; maxChars?: number; overlap?: number }
): Promise<TextChunk[]> {
  const maxChars = opts.maxChars ?? 900;
  const overlap = opts.overlap ?? 120;
  const cleaned = cleanText(text);
  if (!cleaned) return [];

  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: maxChars,
    chunkOverlap: overlap,
    separators: ["\n\n", "\n", ". ", " ", ""],
  });

  const parts = await splitter.splitText(cleaned);
  return parts
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part, index) => ({
      id: `${opts.source}-${index + 1}`,
      source: opts.source,
      text: part,
    }));
}

export async function ingestDocumentChunks(params: {
  dbUserId: string;
  sourceType: "resume" | "jd";
  sourceId: string;
  chunks: TextChunk[];
  embedding: EmbeddingResult;
  embeddingProvider?: EmbeddingProvider;
}) {
  const { dbUserId, sourceType, sourceId, chunks, embedding } = params;
  if (!chunks.length) return 0;
  // Store the vector-space tag so hash and semantic vectors are never mixed.
  const providerTag = params.embeddingProvider ?? embedding.effectiveProvider;
  const metadataJson = JSON.stringify({ embeddingProvider: providerTag });

  await prisma.documentChunk.deleteMany({
    where: { userId: dbUserId, sourceType, sourceId },
  });

  for (let i = 0; i < chunks.length; i++) {
    const vecLiteral = toVectorLiteral(embedding.vectors[i]);
    await prisma.$executeRaw(Prisma.sql`
      INSERT INTO "DocumentChunk"
        ("id", "userId", "sourceType", "sourceId", "chunkIndex", "content", "metadata", "embedding", "createdAt")
      VALUES
        (${randomUUID()}, ${dbUserId}, ${sourceType}, ${sourceId}, ${i}, ${chunks[i].text}, ${metadataJson}::jsonb, ${vecLiteral}::vector, NOW())
    `);
  }
  return chunks.length;
}

/**
 * Hybrid retrieval with 3-way Reciprocal Rank Fusion (RRF):
 *
 *   1. pgvector cosine narrows candidates via the HNSW index (bi-encoder).
 *   2. Lexical overlap preserves exact technical keywords ("Kubernetes",
 *      "PostgreSQL") that embeddings can miss.
 *   3. Local cross-encoder reranker (ms-marco MiniLM, ONNX) rescores the top
 *      candidates jointly with the query — far more precise than either above.
 *
 * The three ranked lists are fused with classic RRF (sum of 1/(60 + rank)),
 * which needs no score normalization between rankers and no hand-tuned weights
 * (replacing the earlier 0.65*cosine + 0.35*lexical weighted blend).
 * Any reranker failure degrades to 2-way RRF; DB failure degrades further to
 * the lexical MVP path in `buildHybridContext`.
 */
export async function hybridRetrieveChunks(params: {
  dbUserId: string;
  sourceType: "resume" | "jd";
  sourceId: string;
  query: string;
  topK?: number;
  embeddingProvider?: EmbeddingProvider;
}): Promise<RetrievalResult> {
  const { dbUserId, sourceType, sourceId, query, topK = 5 } = params;
  // Resolve the vector space actually stored for this document so a query hash
  // never gets compared against semantic vectors (or vice-versa).
  let provider = params.embeddingProvider;
  if (!provider) {
    const sample = await prisma.documentChunk.findFirst({
      where: { userId: dbUserId, sourceType, sourceId },
      orderBy: { createdAt: "desc" },
      select: { metadata: true },
    });
    const meta = sample?.metadata;
    const tag = meta && typeof meta === "object" && "embeddingProvider" in meta
      ? String((meta as Record<string, unknown>).embeddingProvider)
      : "hash";
    provider = tag === "local" || tag === "ollama" || tag === "openai" ? tag : "hash";
  }

  const vecLiteral = toVectorLiteral(await embedQuery(query, provider));
  const candidateLimit = Math.max(topK * 3, 15);

  const rows = await prisma.$queryRaw<VectorChunkRow[]>(Prisma.sql`
    SELECT "id", "content", "chunkIndex", "sourceId",
           1 - ("embedding" <=> ${vecLiteral}::vector) AS "similarity"
    FROM "DocumentChunk"
    WHERE "userId" = ${dbUserId}
      AND "sourceType" = ${sourceType}
      AND "sourceId" = ${sourceId}
      AND "embedding" IS NOT NULL
      AND ("metadata" IS NULL OR "metadata"->>'embeddingProvider' = ${provider})
    ORDER BY "embedding" <=> ${vecLiteral}::vector
    LIMIT ${candidateLimit}
  `);

  if (!rows.length) return { chunks: [], rerankUsed: false };

  const candidates = rows.map((row) => {
    const cosine = Math.min(1, Math.max(0, Number(row.similarity) || 0));
    const lexical = scoreChunk(query, row.content);
    return {
      id: `${sourceType}-${row.chunkIndex + 1}`,
      source: sourceType,
      text: row.content,
      cosine,
      lexical,
      rerank: 0,
    };
  });

  // Cross-encoder rerank only the strongest candidates (rows arrive cosine-ordered);
  // one model run per pair makes reranking everything wasteful.
  const rerankLimit = Math.max(1, Number(process.env.RERANK_TOP_N) || 12);
  const rerankPool = candidates.slice(0, Math.min(rerankLimit, candidates.length));
  const rerank = await rerankPassages(
    query,
    rerankPool.map((c) => c.text)
  );
  if (rerank.used) {
    rerankPool.forEach((candidate, i) => {
      candidate.rerank = rerank.scores[i] ?? 0;
    });
  }

  const vectorRanking = [...candidates]
    .sort((a, b) => b.cosine - a.cosine)
    .map((c) => c.id);
  const lexicalRanking = [...candidates]
    .sort((a, b) => b.lexical - a.lexical)
    .map((c) => c.id);
  const lists = [vectorRanking, lexicalRanking];
  if (rerank.used) {
    lists.push([...rerankPool].sort((a, b) => b.rerank - a.rerank).map((c) => c.id));
  }
  const fused = rrfFuse(lists);

  const chunks: TextChunk[] = candidates
    .map((candidate) => ({
      id: candidate.id,
      source: candidate.source,
      text: candidate.text,
      score: Number((fused.get(candidate.id) ?? 0).toFixed(6)),
    }))
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .slice(0, topK);

  return {
    chunks,
    rerankUsed: rerank.used,
    ...(rerank.reason ? { rerankReason: rerank.reason } : {}),
  };
}

/**
 * Full best-effort vector pipeline:
 * LangChain split -> embed -> pgvector store -> hybrid top-k retrieval.
 * Any infra/embedding failure degrades gracefully to the lexical MVP path.
 */
export async function buildHybridContext(params: {
  dbUserId: string;
  resumeText: string;
  jobDescription: string;
  targetRole: string;
}): Promise<HybridContext> {
  const { dbUserId, resumeText, jobDescription, targetRole } = params;
  const resumeSourceId = sourceIdFor(resumeText);
  const jdSourceId = sourceIdFor(jobDescription);
  const base: HybridContext = {
    used: false,
    method: "lexical-chunk-retrieval (RAG-lite MVP)",
    embeddingProvider: "hash",
    embeddingEffectiveProvider: "hash",
    embeddingDegraded: false,
    rerankUsed: false,
    resumeChunks: [],
    jdChunks: [],
    resumeSourceId,
    jdSourceId,
    chunksStored: 0,
  };

  try {
    const resumeChunks = await chunkWithLangChain(resumeText, {
      source: "resume",
      maxChars: 900,
      overlap: 120,
    });
    const jdChunks = await chunkWithLangChain(jobDescription, {
      source: "jd",
      maxChars: 700,
      overlap: 100,
    });
    if (!resumeChunks.length || !jdChunks.length) return base;

    const allChunks = [...resumeChunks, ...jdChunks];
    const embedding = await embedTexts(allChunks.map((chunk) => chunk.text));
    base.embeddingProvider = embedding.degraded
      ? `${embedding.provider}->hash`
      : embedding.provider;
    base.embeddingEffectiveProvider = embedding.effectiveProvider;
    base.embeddingDegraded = embedding.degraded;
    base.embeddingReason = embedding.reason;

    const storedResume = await ingestDocumentChunks({
      dbUserId,
      sourceType: "resume",
      sourceId: resumeSourceId,
      chunks: resumeChunks,
      embeddingProvider: embedding.effectiveProvider,
      embedding: {
        ...embedding,
        vectors: embedding.vectors.slice(0, resumeChunks.length),
      },
    });
    const storedJd = await ingestDocumentChunks({
      dbUserId,
      sourceType: "jd",
      sourceId: jdSourceId,
      chunks: jdChunks,
      embeddingProvider: embedding.effectiveProvider,
      embedding: {
        ...embedding,
        vectors: embedding.vectors.slice(resumeChunks.length),
      },
    });
    base.chunksStored = storedResume + storedJd;

    const jdKeywords = extractKeywords(jobDescription, 20);
    const resumeQuery = `Target role: ${targetRole}\n${jobDescription.slice(0, 1500)}\n${jdKeywords.join(" ")}`;
    const jdQuery = `Target role: ${targetRole}\n${jobDescription.slice(0, 2000)}`;

    const topResume = await hybridRetrieveChunks({
      dbUserId,
      sourceType: "resume",
      sourceId: resumeSourceId,
      query: resumeQuery,
      topK: 5,
      embeddingProvider: embedding.effectiveProvider,
    });
    const topJd = await hybridRetrieveChunks({
      dbUserId,
      sourceType: "jd",
      sourceId: jdSourceId,
      query: jdQuery,
      topK: 5,
      embeddingProvider: embedding.effectiveProvider,
    });

    if (!topResume.chunks.length || !topJd.chunks.length) return base;

    base.resumeChunks = topResume.chunks;
    base.jdChunks = topJd.chunks;
    base.rerankUsed = topResume.rerankUsed || topJd.rerankUsed;
    base.rerankReason = topResume.rerankReason ?? topJd.rerankReason;
    base.used = true;
    const fusion = `hybrid-pgvector-langchain-rrf${base.rerankUsed ? "+rerank" : ""}`;
    base.method = embedding.degraded
      ? `${fusion} (embedding fallback: hash)`
      : fusion;
    return base;
  } catch (error: unknown) {
    base.error = error instanceof Error ? error.message : "Vector pipeline failed.";
    console.warn("HYBRID VECTOR RAG FALLBACK:", base.error);
    return base;
  }
}
