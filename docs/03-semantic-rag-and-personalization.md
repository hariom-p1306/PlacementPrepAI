# 03 - Real Semantic RAG + Persisted History + Personalized Interview Prep

> Builds on `docs/01-resume-jd-rag-matcher.md` (lexical MVP) and `docs/02-pgvector-langchain-hybrid-rag.md` (pgvector + LangChain + hybrid RAG + pluggable storage).
> Hinglish quick guide for the whole upgrade: `docs/04-rag-upgrade-hinglish-guide.md`.
> This doc explains **what was added, why, how it works, how to run/switch it, and interview talking points**.

---

## 1. Goal & Motivation

Doc 02 shipped the full hybrid pgvector infrastructure, but with `EMBEDDING_PROVIDER=hash` as the default: a deterministic 768-d hashed token/bigram vectorizer that is **not semantic**, plus persisted `DocumentChunk` and `JdMatchReport` rows that were not yet surfaced in the UI.

**Goal for this task:**
1. Enable **real semantic embeddings with zero account, zero API key, and zero Ollama install** — so hybrid retrieval actually understands synonyms and meaning today.
2. Make saved JD match reports useful: **`/history` timeline + score trend + retrieval metadata**.
3. Use saved `DocumentChunk` vectors + `JdMatchReport` gaps to generate **personalized, evidence-grounded interview questions**.
4. **Measure retrieval quality** with a labeled eval corpus (MRR / Precision@5 / Recall@5) and sharpen ranking with a **local cross-encoder reranker + 3-way Reciprocal Rank Fusion (RRF)** — without adding any paid API.

---

## 2. Semantic Embeddings Without a Paid API (`src/lib/embeddings.ts`)

### Provider options (all 768-d to match `vector(768)`)

| `EMBEDDING_PROVIDER` | Engine | Semantic? | Setup / cost | Notes |
|---|---|---|---|---|
| **`local` (default)** | Transformers.js + ONNX Runtime Node, `Xenova/multi-qa-mpnet-base-dot-v1`, `q8` (~105 MB) | ✅ Yes | Free, offline after first model download; no account/card/Ollama | Mean-pooled, L2-normalized 768-d sentence embeddings; cached in gitignored `.data/models` |
| `ollama` | `POST {OLLAMA_BASE_URL}/api/embed` with `nomic-embed-text` | ✅ Yes | Free local after `ollama pull nomic-embed-text` | Requires Ollama desktop service running |
| `openai` | `/v1/embeddings` with `text-embedding-3-small`, `dimensions: 768` | ✅ Yes | Paid API key | Production option |
| `hash` | SHA-256 token+bigram feature hashing into 768 buckets | ❌ No | ₹0, instant, offline | CI/dev fallback; exercises the full pgvector path |

**Why `multi-qa-mpnet-base-dot-v1`?** It is a sentence-transformers model trained specifically for question/passage retrieval (query↔document matching), outputs **768 dimensions** (exact fit for the existing `vector(768)` column + HNSW index), and has a quantized q8 ONNX build (~105 MB) that runs on CPU via `onnxruntime-node`.

**Lazy singleton:** the extractor is created once per Node process and stored on `globalThis.__ppaiLocalExtractor` so Next.js dev HMR does not re-download/re-initialize the model on every request.

```ts
const { pipeline, env } = await import("@huggingface/transformers");
env.cacheDir = path.join(process.cwd(), ".data", "models");
const extractor = await pipeline("feature-extraction", model, {
  dtype: "q8", pooling: "mean", normalize: true,
});
```

**Next.js config:** `next.config.ts` declares `serverExternalPackages: ["@huggingface/transformers", "onnxruntime-node", "sharp"]` so native `.node` binaries are required at runtime instead of bundled by Turbopack/webpack.

### Vector-space isolation (important correctness detail)

Hash vectors and semantic vectors live in the same `vector(768)` column, but their coordinate systems are **not comparable**. To prevent silent garbage cosine scores after switching providers:

- `ingestDocumentChunks()` writes `metadata = { "embeddingProvider": <effectiveProvider> }` into `DocumentChunk.metadata` (existing `Json?` column — no migration needed).
- `embedTexts()` returns both `provider` (requested) and `effectiveProvider` (actually used after fallback).
- `hybridRetrieveChunks()` resolves the provider tag of the stored document, embeds the query with **that same provider**, and filters `("metadata" IS NULL OR "metadata"->>'embeddingProvider' = <provider>)`.
- `buildHybridContext()` passes `embedding.effectiveProvider` through ingest + retrieve, and exposes `embeddingProvider` (e.g. `local->hash` on degradation) and `vectorSpace` (e.g. `hash`) in the API `retrieval` metadata.
- Re-submitting the same resume/JD (`sourceId = sha256(content)[:32]`) deletes and re-inserts its chunks in the new vector space, so switching providers is safe and idempotent.

**Fallback chain (no silent misconfiguration):**
```text
local (ONNX) ──fail──> hash (warning log + degraded: true + "local->hash" in API)
ollama/openai ──fail──> hash
DB / pgvector failure ──fail──> lexical chunk retrieval (Doc 01 MVP)
```

---

## 3. Persisted History API & UI

### `GET /api/history` (`src/app/api/history/route.ts`)
- Clerk auth → `getCurrentDbUserId()`; Redis read rate limit (60/min).
- Parallel queries: latest 30 `JdMatchReport` rows + `DocumentChunk.groupBy(sourceType)` counts.
- Returns:
  - `reports`: full match reports (scores, keywords, strengths, gaps, bullets, questions, `source`, `retrievalMethod`, `embeddingProvider`, timestamps).
  - `trend`: chronological `{ matchScore, atsScore, date }` points for charting.
  - `stats`: `totalReports`, `bestScore`, `latestScore`, `averageScore`, `delta` (latest vs previous), `chunksStored`, `chunkStats`, `embeddingProvider`, `retrievalMethod`.

### `/history` page (`src/app/history/page.tsx`)
Added to `Navbar.tsx` as **"JD History"**. Dark UI consistent with existing pages:
- KPI cards (Reports, Best Match, Latest Match, Average, Vector Chunks).
- Retrieval/embeddings metadata chips.
- **Score trend chart**: dependency-free inline SVG with gridlines, area+line, point labels (no chart library added).
- **Report timeline**: expandable cards with score bars and all saved AI/fallback insights.
- **Personalized Interview Questions** panel (below).

---

## 4. Personalized Interview Questions (RAG-Grounded)

### `src/lib/personalized-interview.ts` + `POST /api/interview/personalized`
**Why:** generic interview questions ignore the candidate's actual resume and the specific JD gaps detected earlier. The data to personalize them is already in Postgres.

**Pipeline:**
1. Load the user's latest `JdMatchReport` (optionally filtered by `targetRole`) → `missingKeywords`, `gaps`, `strengths`, `resumeSourceId`, `jdSourceId`.
2. Resolve `resumeSourceId`/`jdSourceId` from the report or most recent `DocumentChunk` rows for that user.
3. `hybridRetrieveChunks()` (top 3 resume + top 3 JD chunks) using query = `targetRole + missingKeywords + gaps`. Provider auto-resolved from stored chunk metadata, so it always queries the correct vector space.
4. Build a grounded prompt containing retrieved JD/resume chunks + saved gaps + strengths; call Groq `openai/gpt-oss-20b` JSON mode (`reasoning_effort: "low"`, `max_completion_tokens: 2500`, strict `{questions:[{question, focus, basis}]}`).
5. **Deterministic fallback** (no Groq, empty response, or parse error): builds questions from `missingKeywords`, `gaps`, resume keywords, and strengths — labeled with `basis` (`JD gap`, `Saved report gap`, `Retrieved resume chunk`, `Strength validation`), so the user still gets tailored questions and never a 500.

**API:** `POST /api/interview/personalized` accepts `{ targetRole?, difficulty?, count? }` (count 3–8, default 5), rate limited 8/min, Clerk auth. Response includes `groundedIn` provenance (`reportId`, `chunksUsed`, `embeddingProvider`, `retrievalMethod`) and `source` (`ai` | `hybrid-rag` | `fallback`).

---

## 4B. RRF Fusion + Local Cross-Encoder Reranker (Ranking Upgrade)

Even with real semantic embeddings, a bi-encoder (pgvector cosine) embeds query and passage **independently**, so fine-grained term interactions are lost. And hand-tuning `0.65 * cosine + 0.35 * lexical` is fragile because those scores live on different scales.

**What replaced the weighted blend (`src/lib/vector-rag.ts`):**

1. pgvector cosine narrows candidates via HNSW (top `max(topK*3, 15)`), already isolated by user + vector-space tag.
2. Three ranked lists are built over those candidates:
   - `vectorRanking` (cosine similarity),
   - `lexicalRanking` (`scoreChunk` exact keyword overlap),
   - `rerankRanking` — the top `RERANK_TOP_N` (default 12) passages are rescored jointly with the query by a **local ONNX cross-encoder**, `Xenova/ms-marco-MiniLM-L-6-v2` (q8, ~90 MB cached in `.data/models`).
3. `rrfFuse()` (`src/lib/rag-metrics.mjs`) fuses the lists with classic RRF (`sum of 1/(60 + rank)`). Rank-based fusion needs **no score normalization** between cosine, lexical, and sigmoid logits, and **no weights to tune**.

**Reranker details (`src/lib/reranker.ts`):**
- Transformers.js v3 has no `{ text, text_pairs }` reranker pipeline, so it drives `AutoTokenizer` + `AutoModelForSequenceClassification` directly with `text_pair`, producing `[CLS] query [SEP] passage [SEP]` with segment ids 0/1 (verified on the model card's panda example: relevant ≈ +9.4 logit, irrelevant ≈ −11.2; q8 within ~0.1 of fp32).
- Scores are sigmoid-normalized to `(0, 1)` and cached as a process-wide singleton on `globalThis.__ppaiReranker`.
- **Never breaks retrieval:** `RERANK_ENABLED=false` disables it; any model/runtime error logs a warning and returns `used: false`, so RRF gracefully continues with just vector + lexical lists.
- Metadata now reports `retrieval.method = hybrid-pgvector-langchain-rrf+rerank` (or `...-rrf` when rerank is off/unavailable), plus `retrieval.rerankUsed`.

---

## 4C. Retrieval Quality Eval (`npm run rag:eval`)

"Seems better" is not evidence. `src/lib/rag-eval.ts` + `scripts/rag-eval.ts` run the **real ingestion + retrieval path** against a small labeled corpus (10 resume paragraphs, 8 natural-language queries with ground-truth chunk markers), including synonym-gap queries like `"containerized workloads"` → `"Kubernetes"` where hash lexical overlap is near zero.

- Metrics from `src/lib/rag-metrics.mjs`: **MRR**, **Precision@5**, **Recall@5**, average latency per query; 10 unit tests in `tests/rag-metrics.test.mjs` (`node --test tests/rag-metrics.test.mjs`).
- Runs multiple configs (`hash+rerank`, `hash+no-rerank`, `local+rerank`, `local+no-rerank`) by setting `EMBEDDING_PROVIDER` / `RERANK_ENABLED` per run.
- Creates a throwaway `User` in the real Neon DB (so pgvector + HNSW are exercised) and **cascade-deletes it in `finally`** — zero leftover state.
- Example measured run (`--hash`, localhost):
  | config | MRR | P@5 | R@5 | ms/query |
  |---|---|---|---|---|
  | `hash+rerank` | 0.838 | 0.200 | 1.000 | 1278 |
  | `hash+no-rerank` | 0.792 | 0.175 | 0.875 | 384 |

  Rerank improves ordering/recall at the cost of ~900 ms/query on CPU; that is why it only scores the top 12 candidates, and why it can be turned off with one env var. Run `npm run rag:eval -- --all` to compare `hash` vs `local` (semantic ONNX) on the same corpus.

---

## 5. Environment Variables

```env
# Semantic embeddings: local | ollama | openai | hash
EMBEDDING_PROVIDER=local
EMBEDDING_DIM=768
LOCAL_EMBED_MODEL=Xenova/multi-qa-mpnet-base-dot-v1
LOCAL_EMBED_DTYPE=q8

# Local cross-encoder reranker (disabled only if you need minimum latency)
RERANK_ENABLED=true
RERANK_MODEL=Xenova/ms-marco-MiniLM-L-6-v2
RERANK_DTYPE=q8
RERANK_TOP_N=12

# Optional alternative semantic providers (no code change to switch)
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_EMBED_MODEL=nomic-embed-text
# OPENAI_API_KEY=

# Existing stack
STORAGE_PROVIDER=local
DATABASE_URL=...   # Neon Postgres + pgvector
GROQ_API_KEY=...
```

Switching is one env line + dev server restart:
- `EMBEDDING_PROVIDER=local` → free built-in ONNX semantic embeddings (active now)
- `EMBEDDING_PROVIDER=ollama` → free local Ollama semantic embeddings
- `EMBEDDING_PROVIDER=openai` → paid production embeddings
- `EMBEDDING_PROVIDER=hash` → zero-setup offline lexical-vector mode

---

## 6. How to Test

1. `npm run dev` → open `http://localhost:3000/resume` → run a JD match.
   - First call downloads the ~105 MB q8 model once into `.data/models` (may take ~30–90 s depending on network); subsequent calls are fast.
   - API `retrieval` metadata should show `embeddingProvider: "local"`, `vectorSpace: "local"`, `method: "hybrid-pgvector-langchain-rrf+rerank"`, `rerankUsed: true`.
   - First rerank call also downloads `Xenova/ms-marco-MiniLM-L-6-v2` q8 (~90 MB) once into `.data/models`.
2. Open `http://localhost:3000/history` (Navbar → **JD History**):
   - KPI cards + trend chart + expandable report timeline.
   - Click **Generate Questions** → questions grounded in your JD gaps and retrieved resume/JD chunks; `groundedIn.chunksUsed > 0`, `retrievalMethod: hybrid-pgvector-langchain-rrf+rerank`.
3. Verify DB:
   ```sql
   SELECT "metadata"->>'embeddingProvider' AS space, "sourceType", count(*)
   FROM "DocumentChunk" GROUP BY 1, 2;
   SELECT count(*) FROM "JdMatchReport";
   ```
4. Semantic sanity check: paste a resume with `"Kubernetes"` and a JD with `"k8s container orchestration"` — semantic embeddings should rank that chunk high even with zero exact keyword overlap (hash cannot do this).
5. Retrieval eval harness (uses real Neon DB with a temporary user, cleaned up automatically):
   ```bash
   npm test                          # includes 10 rag-metrics unit tests
   npm run rag:eval                  # fast, no model download: hash, rerank on/off
   npx tsx scripts/rag-eval.ts --hash # same, explicit flag
   npx tsx scripts/rag-eval.ts --all  # hash vs local semantic, rerank on/off
   npx tsx scripts/rag-eval.ts --local --rerank-only
   ```

---

## 7. Files Added / Changed

| File | Purpose |
|---|---|
| `src/lib/embeddings.ts` | Added `local` (Transformers.js ONNX) provider, `effectiveProvider`, query vector-space matching |
| `src/lib/vector-rag.ts` | Metadata provider tag on ingest, vector-space isolation in retrieval, 3-way RRF fusion + reranker wiring, `embeddingEffectiveProvider` and `rerankUsed` in `HybridContext` |
| `src/lib/rag-metrics.mjs` *(new)* | Pure `rrfFuse()`, MRR, Precision@k, Recall@k | Shared by fusion, eval, and unit tests |
| `src/lib/reranker.ts` *(new)* | Local ONNX cross-encoder (`ms-marco-MiniLM-L-6-v2` q8), fail-safe | Precision boost with zero API cost |
| `src/lib/rag-eval.ts` + `scripts/rag-eval.ts` *(new)* | Labeled corpus + `npm run rag:eval` CLI | Measured MRR/P@5/R@5 comparison |
| `tests/rag-metrics.test.mjs` *(new)* | 10 unit tests for metrics + RRF | Regression guard for fusion logic |
| `src/lib/personalized-interview.ts` *(new)* | RAG-grounded personalized question generation + deterministic fallback |
| `src/app/api/interview/personalized/route.ts` *(new)* | Auth + rate-limited endpoint |
| `src/app/api/history/route.ts` *(new)* | JD report history, trend, stats, chunk counts |
| `src/app/history/page.tsx` *(new)* | Timeline, SVG trend chart, personalized questions UI |
| `src/components/ui/Navbar.tsx` | Added "JD History" link |
| `next.config.ts` | `serverExternalPackages` for ONNX/sharp native modules |
| `.env.local` | `EMBEDDING_PROVIDER=local`, model + dtype settings |
| `package.json` | Added `@huggingface/transformers@3.8.1`, `tsx`, `rag:eval` script, expanded `test` script |

---

## 8. Interview Talking Points

### 30-second version
> "I made the RAG pipeline genuinely semantic without adding a paid API or external service. Embeddings now run locally with a quantized 768-d MPNet ONNX model via Transformers.js — cached on disk — with Ollama, OpenAI, and a hash fallback behind the same adapter. I tag every stored vector with the embedding provider in chunk metadata so queries always run in the same vector space. I also fused pgvector cosine, lexical overlap, and a free local ONNX cross-encoder reranker using Reciprocal Rank Fusion instead of hand-tuned weights, measured retrieval quality with a labeled eval harness (MRR/Precision@5/Recall@5), surfaced persisted JD match reports in a `/history` page with score trends, and built a personalized interview question generator that retrieves the user's resume/JD chunks and grounds questions in their actual JD gaps."

### 2-minute version
> "The earlier version used hashed vectors to test the pgvector + HNSW + hybrid retrieval plumbing, but hashed vectors aren't semantic. Installing Ollama or paying for an embeddings API wasn't ideal, so I added a local ONNX provider using Transformers.js with `multi-qa-mpnet-base-dot-v1` quantized to q8 — 768 dimensions, ~105 MB, mean-pooled and L2-normalized, cached in `.data/models` behind a process-wide singleton. Because hash and semantic vectors share the same `vector(768)` column, I record the effective embedding provider in each chunk's JSON metadata and resolve that tag before embedding the query — that prevents comparing vectors from different spaces. On top of the persisted data, `/api/history` returns report timelines, chronological score trends, and chunk counts; `/history` renders them with a dependency-free SVG chart. To sharpen ranking beyond a bi-encoder, `hybridRetrieveChunks()` builds cosine, lexical, and cross-encoder (`ms-marco-MiniLM-L-6-v2`, q8 ONNX) rankings over the top candidates and combines them with Reciprocal Rank Fusion (`sum of 1/(60 + rank)`), avoiding score normalization between different scales; the reranker is fail-safe and only scores the top 12 candidates to bound CPU cost. I added a labeled eval harness (`npm run rag:eval`) that runs the real pgvector + HNSW pipeline against a disposable DB user and reports MRR, Precision@5, Recall@5, and latency, so ranking changes are measured rather than guessed. Finally, `/api/interview/personalized` takes the latest report's missing keywords and gaps, performs the same hybrid retrieval over the user's resume and JD chunks, and asks Groq for questions grounded strictly in that evidence — with a deterministic fallback built from the same gaps if the LLM is unavailable."

### Likely follow-ups

| Question | Short answer |
|---|---|
| "Why local ONNX instead of just Ollama?" | Zero install/service for the user and works in dev/CI; Ollama remains one env switch away for a local server workflow. |
| "Why 768 dimensions?" | Matches `multi-qa-mpnet-base-dot-v1`, `nomic-embed-text`, and `text-embedding-3-small` (`dimensions: 768`), so `vector(768)` + HNSW never needs rebuilding. |
| "What happens if you switch embedding providers?" | Chunk `metadata.embeddingProvider` tags the vector space; retrieval resolves the tag and embeds the query with the matching provider, and re-submitting content replaces its chunks idempotently by `sourceId`. |
| "Why a deterministic fallback for questions?" | Guarantees the feature works without Groq/quota and every question still cites its evidence (`JD gap`, `Resume chunk`, etc.). |
| "Why no chart library?" | The trend is a single small series; inline SVG avoids adding a heavyweight client dependency and keeps the bundle small. |
| "How is this personalized safely?" | Every query filters by `userId` from Clerk auth; no cross-user chunk or report access; user deletion cascades to chunks/reports. |
| "Why RRF instead of weighted scores?" | Cosine, lexical overlap, and cross-encoder logits live on different scales; rank-based RRF needs no normalization or weight tuning, and degrades cleanly to 2 lists if the reranker fails. |
| "Why rerank only the top 12?" | A cross-encoder runs one model pass per (query, passage) pair, so it is too slow for the whole corpus; cheap HNSW + lexical retrieval narrows candidates first. |
| "How do you know retrieval actually improved?" | `npm run rag:eval` measures MRR / Precision@5 / Recall@5 on a labeled corpus with synonym-gap queries across hash vs local and rerank on vs off; unit tests cover the metrics and fusion math. |
