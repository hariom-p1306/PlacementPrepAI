import path from "node:path";

/**
 * Local cross-encoder reranker — free and offline, using the same
 * Transformers.js + ONNX Runtime stack as the local embedding provider.
 *
 * Model: `Xenova/ms-marco-MiniLM-L-6-v2` (BERT-style cross-encoder trained on
 * MS MARCO query/passage relevance). Verified behaviour in this repo:
 * sigmoid(logits) ≈ 0.9999 for on-topic pairs, ≈ 0.0000 for unrelated pairs,
 * and the q8 quantized build scores within ~0.1 of fp32, so q8 is the default.
 *
 * Why a cross-encoder at all? Bi-encoder retrieval (pgvector) embeds query and
 * passage independently, so fine-grained term interactions are lost. A
 * cross-encoder reads the pair jointly and is far more precise — but costs one
 * model run per candidate, so we only rerank the top N candidates
 * (`RERANK_TOP_N`, default 12) after cheap retrieval has narrowed the field.
 *
 * Transformers.js v3 has no `{ text, text_pairs }` reranker pipeline, so this
 * drives `AutoTokenizer` + `AutoModelForSequenceClassification` directly with
 * `text_pair` inputs (verified: encodes `[CLS] query [SEP] passage [SEP]`
 * with segment ids 0/1).
 */

type TensorLike = { tolist(): number[][] };
type RerankTokenizer = (
  text: string[],
  options: { text_pair: string[]; padding: boolean; truncation: boolean }
) => unknown;
type RerankModel = (inputs: unknown) => Promise<{ logits: TensorLike }>;

type RerankerPair = { tokenizer: RerankTokenizer; model: RerankModel };

const globalForReranker = globalThis as typeof globalThis & {
  __ppaiReranker?: Promise<RerankerPair>;
};

export function isRerankEnabled(): boolean {
  return process.env.RERANK_ENABLED !== "false";
}

async function getReranker(): Promise<RerankerPair> {
  if (!globalForReranker.__ppaiReranker) {
    globalForReranker.__ppaiReranker = (async () => {
      const { AutoTokenizer, AutoModelForSequenceClassification, env } =
        await import("@huggingface/transformers");
      env.allowLocalModels = true;
      env.allowRemoteModels = true;
      // Same gitignored cache as the embedding model.
      env.cacheDir = path.join(process.cwd(), ".data", "models");
      const model = process.env.RERANK_MODEL || "Xenova/ms-marco-MiniLM-L-6-v2";
      const dtype = (process.env.RERANK_DTYPE || "q8") as "q8" | "fp32";
      const tokenizer = (await AutoTokenizer.from_pretrained(model)) as unknown as RerankTokenizer;
      const seqModel = (await AutoModelForSequenceClassification.from_pretrained(model, {
        dtype,
      })) as unknown as RerankModel;
      return { tokenizer, model: seqModel };
    })().catch((error: unknown) => {
      globalForReranker.__ppaiReranker = undefined;
      throw error;
    });
  }
  return globalForReranker.__ppaiReranker;
}

export type RerankResult = {
  /** Sigmoid-normalized relevance score per passage (0..1, aligned with input order). Empty when not used. */
  scores: number[];
  used: boolean;
  reason?: string;
};

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

/**
 * Score (query, passage) pairs with the local cross-encoder.
 * Never throws: any failure returns `used: false` so retrieval degrades
 * gracefully to RRF over vector + lexical rankings only.
 */
export async function rerankPassages(query: string, passages: string[]): Promise<RerankResult> {
  if (!passages.length) return { scores: [], used: false, reason: "no passages" };
  if (!isRerankEnabled()) return { scores: [], used: false, reason: "disabled" };
  try {
    const { tokenizer, model } = await getReranker();
    const inputs = tokenizer(new Array(passages.length).fill(query), {
      text_pair: passages,
      padding: true,
      truncation: true,
    });
    const output = await model(inputs);
    const rows = output.logits.tolist();
    const scores = rows.map((row) => {
      const logit = Array.isArray(row) ? Number(row[0] ?? 0) : 0;
      return sigmoid(logit);
    });
    return { scores, used: true };
  } catch (error: unknown) {
    const reason = error instanceof Error ? error.message : "Reranker failed.";
    console.warn("RERANKER UNAVAILABLE (continuing without rerank):", reason);
    return { scores: [], used: false, reason };
  }
}
