import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { embedTexts } from "@/lib/embeddings";
import { ingestDocumentChunks, hybridRetrieveChunks, type RetrievalResult } from "@/lib/vector-rag";
import type { TextChunk } from "@/lib/rag";
import {
  meanReciprocalRank,
  precisionAtK,
  recallAtK,
  reciprocalRank,
} from "@/lib/rag-metrics.mjs";

/**
 * RAG retrieval evaluation harness.
 *
 * Measures the REAL end-to-end pipeline (pgvector + HNSW + lexical + optional
 * cross-encoder rerank + RRF fusion) against a small labeled corpus, so
 * retrieval-quality claims are measured, not vibes. Runs through the same
 * `ingestDocumentChunks` / `hybridRetrieveChunks` code paths as production,
 * under a throwaway DB user that is cascade-deleted afterwards.
 *
 * Driven by `npm run rag:eval` (scripts/rag-eval.ts), which runs multiple
 * configs (hash vs local embeddings, rerank on/off) for comparison.
 */

/** Corpus paragraph + ground-truth markers. A chunk is "relevant" for a query when it contains any of the query's markers. */
type CorpusEntry = { text: string; markers: string[] };
type EvalQuery = { query: string; markers: string[] };

/**
 * Eval corpus v1 — one paragraph per chunk (ingested directly, no splitting),
 * mirroring a realistic resume. Markers are unique substrings so relevance
 * ground truth is deterministic. Distractor chunks have no markers.
 */
export const EVAL_CORPUS: CorpusEntry[] = [
  {
    text: "CloudShip — infrastructure project. Designed and operated production Kubernetes clusters, wrote Helm charts for service rollout, configured pod autoscaling, and set up Prometheus and Grafana monitoring for container orchestration workloads.",
    markers: ["Kubernetes"],
  },
  {
    text: "ShopLite storefront — built the customer-facing web app with React and Redux Toolkit, implemented server-side rendering with Next.js, and raised the Lighthouse performance score from 54 to 96.",
    markers: ["React"],
  },
  {
    text: "Led database performance work at my internship: profiled slow PostgreSQL queries, introduced composite indexes and connection pooling, and cut p95 dashboard latency from 1.8s to 210ms.",
    markers: ["PostgreSQL"],
  },
  {
    text: "Machine learning coursework: trained a scikit-learn random forest and gradient boosting pipeline on tabular churn data, ran stratified cross-validation, and served the winning model behind a FastAPI endpoint.",
    markers: ["scikit-learn"],
  },
  {
    text: "Payments backend — developed Node.js and Express REST services with JWT authentication, idempotent checkout flows, and Jest integration tests at 85 percent coverage.",
    markers: ["Node.js"],
  },
  {
    text: "Led the campus coding club as president, organized a 24-hour hackathon with 180 participants, and mentored 12 junior students on data structures and algorithms preparation.",
    markers: [],
  },
  {
    text: "Operating systems coursework: implemented a Unix shell with job control in C, and studied process scheduling, virtual memory, and file system internals.",
    markers: [],
  },
  {
    text: "Hobby project — a Flutter mobile app for tracking gym workouts with local SQLite storage and weekly progress charts.",
    markers: ["Flutter"],
  },
  {
    text: "Volunteered as a graphic designer for the college fest, creating posters and social media campaigns in Figma and Adobe Illustrator.",
    markers: [],
  },
  {
    text: "Public speaking: won second place at the national debate championship and hosted the departmental podcast for two seasons.",
    markers: [],
  },
];

/**
 * Eval queries v1 — natural-language questions, mixing:
 * - control queries with direct token overlap (hash should find them),
 * - synonym/semantic-gap queries with near-zero lexical overlap
 *   ("containerized workloads" vs "Kubernetes clusters") that only real
 *   semantic embeddings should rank highly.
 */
export const EVAL_QUERIES: EvalQuery[] = [
  { query: "experience deploying and managing containerized workloads in cloud native environments", markers: ["Kubernetes"] },
  { query: "which project built the customer facing web interface with component based ui state", markers: ["React"] },
  { query: "work on tuning slow relational database queries and adding indexes", markers: ["PostgreSQL"] },
  { query: "training tree based machine learning models on tabular data", markers: ["scikit-learn"] },
  { query: "backend services for payments with authentication and automated tests", markers: ["Node.js"] },
  { query: "infrastructure as code and cluster management experience", markers: ["Kubernetes"] },
  { query: "devops and site reliability work with observability dashboards", markers: ["Kubernetes"] },
  { query: "personal mobile application project for tracking workouts", markers: ["Flutter"] },
];

export type RetrievalEvalReport = {
  label: string;
  embeddingProvider: string;
  rerankRequested: boolean;
  rerankUsed: boolean;
  queryCount: number;
  corpusChunks: number;
  mrr: number;
  precisionAt5: number;
  recallAt5: number;
  avgLatencyMs: number;
  perQuery: Array<{
    query: string;
    relevantIds: string[];
    rankedIds: string[];
    reciprocalRank: number;
    precisionAt5: number;
    recallAt5: number;
    latencyMs: number;
  }>;
};

function relevantIdsForQuery(query: EvalQuery): string[] {
  const ids: string[] = [];
  EVAL_CORPUS.forEach((entry, i) => {
    if (entry.markers.some((m) => query.markers.includes(m))) {
      ids.push(`resume-${i + 1}`);
    }
  });
  return ids;
}

/**
 * Run the labeled retrieval eval under a throwaway user.
 * Env at call time decides the embedding provider + rerank on/off, so the
 * caller (script) controls configs; the report records what actually happened.
 */
export async function runRetrievalEval(params: {
  label: string;
  rerankRequested: boolean;
}): Promise<RetrievalEvalReport> {
  const { label, rerankRequested } = params;
  const user = await prisma.user.create({
    data: { clerkId: `rag-eval-${Date.now()}-${randomUUID().slice(0, 8)}` },
  });

  try {
    const sourceId = "eval-corpus-v1";
    const chunks: TextChunk[] = EVAL_CORPUS.map((entry, i) => ({
      id: `resume-${i + 1}`,
      source: "resume",
      text: entry.text,
    }));

    const embedding = await embedTexts(EVAL_CORPUS.map((entry) => entry.text));
    await ingestDocumentChunks({
      dbUserId: user.id,
      sourceType: "resume",
      sourceId,
      chunks,
      embeddingProvider: embedding.effectiveProvider,
      embedding,
    });

    let rerankUsed = false;
    const perQuery: RetrievalEvalReport["perQuery"] = [];

    for (const evalQuery of EVAL_QUERIES) {
      const relevantIds = relevantIdsForQuery(evalQuery);
      const startedAt = Date.now();
      const result: RetrievalResult = await hybridRetrieveChunks({
        dbUserId: user.id,
        sourceType: "resume",
        sourceId,
        query: evalQuery.query,
        topK: 5,
        embeddingProvider: embedding.effectiveProvider,
      });
      const latencyMs = Date.now() - startedAt;
      if (result.rerankUsed) rerankUsed = true;

      const rankedIds = result.chunks.map((chunk) => chunk.id);
      perQuery.push({
        query: evalQuery.query,
        relevantIds,
        rankedIds,
        reciprocalRank: reciprocalRank(rankedIds, relevantIds),
        precisionAt5: precisionAtK(rankedIds, relevantIds, 5),
        recallAt5: recallAtK(rankedIds, relevantIds, 5),
        latencyMs,
      });
    }

    const mrr = meanReciprocalRank(
      perQuery.map((q) => ({ rankedIds: q.rankedIds, relevantIds: q.relevantIds }))
    );
    const avg = (list: number[]) =>
      list.length ? list.reduce((s, v) => s + v, 0) / list.length : 0;

    return {
      label,
      embeddingProvider: embedding.effectiveProvider,
      rerankRequested,
      rerankUsed,
      queryCount: perQuery.length,
      corpusChunks: chunks.length,
      mrr,
      precisionAt5: avg(perQuery.map((q) => q.precisionAt5)),
      recallAt5: avg(perQuery.map((q) => q.recallAt5)),
      avgLatencyMs: Math.round(avg(perQuery.map((q) => q.latencyMs))),
      perQuery,
    };
  } finally {
    // Cascade removes all eval chunks; never leaves state behind.
    await prisma.user.delete({ where: { id: user.id } }).catch(() => undefined);
  }
}
