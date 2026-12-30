/**
 * Pure, dependency-free retrieval metrics + Reciprocal Rank Fusion (RRF).
 *
 * Kept as plain `.mjs` (like `src/lib/dashboard-metrics.mjs`) so the same code
 * is importable from TypeScript app code (allowJs) and from `node:test`
 * without any build step.
 *
 * Used by:
 * - `src/lib/vector-rag.ts`  -> rrfFuse() to combine vector/lexical/rerank rankings
 * - `src/lib/rag-eval.ts`    -> MRR / Precision@k / Recall@k to score retrieval quality
 * - `scripts/rag-eval.ts`    -> CLI eval report
 * - `tests/rag-metrics.test.mjs` -> unit tests
 */

/**
 * Reciprocal rank of the first relevant item in a ranked list.
 * 1.0 when the top result is relevant, 0.5 for rank 2, 0 when nothing relevant.
 * @param {string[]} rankedIds Items in rank order.
 * @param {string[]} relevantIds Ground-truth relevant ids.
 * @returns {number}
 */
export function reciprocalRank(rankedIds, relevantIds) {
  if (!rankedIds.length || !relevantIds.length) return 0;
  const relevant = new Set(relevantIds);
  for (let i = 0; i < rankedIds.length; i++) {
    if (relevant.has(rankedIds[i])) return 1 / (i + 1);
  }
  return 0;
}

/**
 * Mean Reciprocal Rank over multiple queries.
 * @param {Array<{ rankedIds: string[]; relevantIds: string[] }>} runs
 * @returns {number}
 */
export function meanReciprocalRank(runs) {
  if (!runs.length) return 0;
  const total = runs.reduce((sum, run) => sum + reciprocalRank(run.rankedIds, run.relevantIds), 0);
  return total / runs.length;
}

/**
 * Precision@k: fraction of the top-k results that are relevant.
 * @param {string[]} rankedIds
 * @param {string[]} relevantIds
 * @param {number} k
 * @returns {number}
 */
export function precisionAtK(rankedIds, relevantIds, k) {
  if (!k || k <= 0) return 0;
  const relevant = new Set(relevantIds);
  const topK = rankedIds.slice(0, k);
  let hits = 0;
  for (const id of topK) if (relevant.has(id)) hits++;
  return hits / k;
}

/**
 * Recall@k: fraction of all relevant items that appear in the top-k results.
 * @param {string[]} rankedIds
 * @param {string[]} relevantIds
 * @param {number} k
 * @returns {number}
 */
export function recallAtK(rankedIds, relevantIds, k) {
  if (!relevantIds.length || !k || k <= 0) return 0;
  const relevant = new Set(relevantIds);
  const topK = new Set(rankedIds.slice(0, k));
  let hits = 0;
  for (const id of relevant) if (topK.has(id)) hits++;
  return hits / relevant.size;
}

/**
 * Reciprocal Rank Fusion over multiple ranked lists.
 *
 * Classic RRF (k = 60, from the Cormack et al. paper): an item's fused score is
 * the sum of 1/(k + rank) across every list it appears in. Rank-based, so it
 * needs no score normalization between heterogeneous rankers (cosine
 * similarity, lexical overlap, and cross-encoder logits live on totally
 * different scales) and has no weights to hand-tune.
 *
 * @param {string[][]} lists Ranked id lists (rank 1 = first element).
 * @param {{ k?: number }} [options] RRF constant, defaults to 60.
 * @returns {Map<string, number>} id -> fused score (higher is better).
 */
export function rrfFuse(lists, options = {}) {
  const k = Number.isFinite(options.k) ? Number(options.k) : 60;
  const fused = new Map();
  for (const list of lists || []) {
    if (!Array.isArray(list)) continue;
    for (let i = 0; i < list.length; i++) {
      const id = list[i];
      fused.set(id, (fused.get(id) || 0) + 1 / (k + i + 1));
    }
  }
  return fused;
}
