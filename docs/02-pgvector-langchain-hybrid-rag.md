# 02 - Production-Ready RAG Upgrade: pgvector + LangChain + Hybrid Retrieval + Pluggable Storage

> Builds on `docs/01-resume-jd-rag-matcher.md` (RAG-lite lexical MVP).
> Next: `docs/03-semantic-rag-and-personalization.md` (real local semantic embeddings, JD history, RAG-grounded personalized interview questions, RRF + reranker + eval).
> Hinglish quick guide: `docs/04-rag-upgrade-hinglish-guide.md`.
> This document explains **what was built, why each decision was made, how it works internally, how to run/switch it, and what to say in an interview**.

---

## 1. Goal & Motivation

The MVP in Doc 01 had three limitations:

1. **Retrieval was lexical only** — keyword overlap cannot understand synonyms or semantic match (e.g. `"k8s"` vs `"Kubernetes"`, `"DB"` vs `"PostgreSQL"`).
2. **No persistence** — every JD match result disappeared after the response; no history, no personalization, no retrieved user context for interview/mentor features.
3. **Storage had a billing dependency** — the AWS account's billing ended, so the S3 upload path returned `403 InvalidAccessKeyId`, while Cloudflare R2 activation required linking a payment method.

**Goal for this task:**
- Upgrade retrieval to **true vector + hybrid search** using **pgvector on the existing Neon Postgres** (no AWS dependency, no extra database bill).
- Add **selective LangChain** (splitter) without rewriting existing simple routes.
- Persist **chunks + JD match reports** so future features (personalized interview Qs, mentor history, resume versions) can query them.
- Add a **zero-cost local disk storage provider** so file upload works in dev/demo today, while **AWS S3 and Cloudflare R2 implementations remain completely intact** and switchable via a single env variable.

---

## 2. Big-Picture Architecture

```text
                         ┌───────────────────────────────────────────────┐
                         │  STORAGE (pluggable, env-only switch)         │
  UI (/resume)           │  STORAGE_PROVIDER=local -> .data/uploads/     │
   ├── file ────────────>│  STORAGE_PROVIDER=s3    -> AWS S3 presigned   │
   │                     │  STORAGE_PROVIDER=r2    -> Cloudflare R2      │
   │                     └───────────────────────────────────────────────┘
   │                                      │ optional key (resumeS3Key)
   ├── browser pdfjs/TXT local parse ──────┤
   │                                      ▼
   └── resumeText + jobDescription + targetRole
            │
            ▼
   POST /api/resume/match-jd
     ├── Clerk auth + Redis rate limit + body/text validation
     ├── getCurrentDbUserId()  -> Neon Postgres User
     ├── buildHybridContext()  [src/lib/vector-rag.ts]
     │     ├── LangChain RecursiveCharacterTextSplitter (resume/JD chunks)
     │     ├── embedTexts()    [src/lib/embeddings.ts: local | ollama | openai | hash]
     │     ├── ingestDocumentChunks() -> DocumentChunk (vector(768) + HNSW)
     │     └── hybridRetrieveChunks() -> 3-way RRF (cosine + lexical + cross-encoder rerank)
     │           └── on any failure -> graceful lexical MVP fallback
     ├── buildContextBlock(top 5 JD + top 5 resume chunks)
     ├── Groq (openai/gpt-oss-20b, JSON mode) -> normalized result
     │     └── on AI failure -> lexical fallback (HTTP 200, source: fallback)
     └── saveMatchReport() -> JdMatchReport (best-effort, never breaks response)
            │
            ▼
   UI: "JD Match Result (Hybrid RAG)" + retrieval/embedding metadata
```

**Key design principle:** the RAG pipeline consumes **extracted text**, not files. Object storage (local/S3/R2) only archives the original blob, so chunking, embeddings, pgvector, and LangChain have **zero coupling to the storage provider**.

---

## 3. What Was Implemented (File-by-File)

| File | What changed | Why |
|---|---|---|
| `src/lib/s3.ts` | Added `STORAGE_PROVIDER=local` branch alongside existing `s3` and `r2`; `getStorageProvider()` now returns `"s3" \| "r2" \| "local"` | Single switch for all storage providers; AWS/R2 code paths unchanged |
| `src/lib/upload-policy.ts` *(new)* | Shared `allowedUploadTypes`, `MAX_UPLOAD_BYTES` (5 MB), `sanitizeUploadFileName()`, `buildResumeObjectKey()` | Same security policy for S3, R2 and local disk |
| `src/app/api/upload/presigned-url/route.ts` | Added early `local` branch returning a same-origin PUT URL `/api/upload/local?key=...`; rest of S3/R2 presigner code untouched | Browser upload flow (`uploadFileToS3`) stays identical |
| `src/app/api/upload/local/route.ts` *(new)* | `PUT` handler with Clerk auth, key ownership check, MIME allowlist, 5 MB cap, path-traversal protection, writes to `.data/uploads/...` | Free, card-free real upload for dev/demo |
| `src/lib/upload-to-s3.ts` | Handles relative local upload URL; provider-aware error labels (`AWS S3`, `Cloudflare R2`, `local storage`) | Clear errors regardless of provider |
| `prisma/schema.prisma` | Added `DocumentChunk` (`Unsupported("vector(768)")`) + `JdMatchReport`; added `User` relations | Vector store + match report history |
| `prisma/migrations/20261229000000_add_pgvector_document_chunks/migration.sql` *(new)* | `CREATE EXTENSION IF NOT EXISTS vector;`, tables, indexes, HNSW cosine index | Reproducible DB schema |
| `src/lib/embeddings.ts` *(new)* | Provider adapter: `local` / `hash` / `ollama` / `openai`, all 768-d, with automatic fallback to `hash` | Free local semantic embeddings by default (Doc 03) |
| `src/lib/vector-rag.ts` *(new)* | LangChain splitter, pgvector ingestion, 3-way RRF retrieval (cosine + lexical + reranker), best-effort orchestration | Core of the RAG upgrade |
| `src/lib/rag-metrics.mjs` *(new)* | Pure `rrfFuse()` + MRR / Precision@k / Recall@k metrics | No-score-normalization fusion + measurable eval (Doc 03) |
| `src/lib/reranker.ts` *(new)* | Local ONNX cross-encoder (`ms-marco-MiniLM-L-6-v2`, q8) rescoring top N candidates (Doc 03) | Better precision than bi-encoder alone, zero API cost |
| `src/lib/rag-eval.ts` + `scripts/rag-eval.ts` *(new)* | Labeled eval corpus + `npm run rag:eval` harness (Doc 03) | Measures retrieval quality instead of guessing |
| `src/lib/rag.ts` | Exported `tokenize()` and `scoreChunk()` for reuse by the hybrid scorer | Reuse existing lexical scoring, no duplication |
| `src/app/api/resume/match-jd/route.ts` | Uses `buildHybridContext()`, extends `retrieval` metadata, persists `JdMatchReport` best-effort | Upgraded endpoint without changing its response contract |
| `src/app/resume/page.tsx` | Result header "Hybrid RAG", shows embedding provider + stored chunks; cleaned `any` type | UI reflects the new pipeline |
| `package.json` | Added `@langchain/textsplitters`, `ws` | LangChain splitter + Turbopack optional `ws` import fix |
| `.env.local` / `.gitignore` | `STORAGE_PROVIDER=local`, `LOCAL_UPLOAD_DIR=.data/uploads`, embedding settings; gitignored `/.data/` | Zero-billing dev config, uploaded files not committed |
| `docs/02-...` *(this doc)* | Full engineering + interview documentation | Interview prep |

---

## 4. Storage: Provider-Agnostic Design (AWS S3 untouched)

`src/lib/s3.ts` resolves config from `STORAGE_PROVIDER`:

| Provider | Env needed | Upload mechanism | Status |
|---|---|---|---|
| `s3` **(default)** | `AWS_REGION`, `AWS_S3_BUCKET_NAME`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | 60s presigned `PutObject` URL → S3 | **Original implementation preserved** |
| `r2` | `R2_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Same `@aws-sdk/client-s3` + presigner, endpoint `https://<account>.r2.cloudflarestorage.com`, region `auto` | Ready, env-only switch |
| `local` *(active now)* | `LOCAL_UPLOAD_DIR` (default `.data/uploads`) | Browser `PUT /api/upload/local?key=...` → server writes file | Active: zero billing/card |

```env
# Switch any time with ONE line; no code rewrite:
STORAGE_PROVIDER=local   # dev/demo (free)
STORAGE_PROVIDER=s3      # AWS S3 (future free tier / valid keys)
STORAGE_PROVIDER=r2      # Cloudflare R2 (free tier with card on file)
```

**Local upload security controls** (same as S3/R2):
- Clerk `auth()` required on both `/api/upload/presigned-url` and `/api/upload/local`.
- Redis rate limit: 10 upload URLs / 10 min per user.
- Key must match `users/{clerkUserId}/resumes/<safe-filename>`; allowlist `^[a-zA-Z0-9._-]+$` plus `..` check and resolved-path prefix check prevent path traversal.
- MIME allowlist (PDF, TXT, DOCX) and 5 MB cap enforced on both steps.
- Files are saved outside `public/`, so they are **not publicly served**.

**Why local disk is dev-only:** serverless platforms (Vercel, etc.) have ephemeral/read-only filesystems and multiple instances do not share local disk. Production uses the S3-compatible path (S3 or R2) — which is why it was never removed.

---

## 5. pgvector Migration (Neon Postgres)

Neon Postgres free tier has `vector 0.8.7` available (verified via `pg_available_extensions`). Migration `20261229000000_add_pgvector_document_chunks`:

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE "DocumentChunk" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "sourceType" TEXT NOT NULL,      -- "resume" | "jd" | "note"
  "sourceId" TEXT NOT NULL,        -- deterministic sha256(content)[:32]
  "chunkIndex" INTEGER NOT NULL,
  "content" TEXT NOT NULL,
  "metadata" JSONB,
  "embedding" vector(768),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "DocumentChunk_userId_sourceType_sourceId_idx"
  ON "DocumentChunk"("userId", "sourceType", "sourceId");
CREATE INDEX "DocumentChunk_embedding_hnsw_idx"
  ON "DocumentChunk" USING hnsw ("embedding" vector_cosine_ops);
```

Plus `JdMatchReport` with all scores, keyword arrays, strengths/gaps/bullets/questions, `source`, `retrievalMethod`, `embeddingProvider`, `resumeSourceId`, `jdSourceId`, and `(userId, createdAt DESC)` index.

**Why 768 dimensions?** Matches `nomic-embed-text` (Ollama, free local semantic model) and `text-embedding-3-small` with `dimensions: 768` (OpenAI, production). Using one fixed dimension keeps `vector(768)` and the HNSW index stable across providers; the hash embedder also emits 768-d vectors.

**Why HNSW?** Approximate nearest-neighbour search scales better than exact scan as chunks grow, with cosine distance (`<=>`) appropriate for normalized text embeddings. Filtering by `userId`, `sourceType`, and `sourceId` isolates each user's documents (tenant isolation).

**Idempotent ingestion:** `sourceId = sha256(cleanText(text)).slice(0, 32)`. Before inserting, we `deleteMany({ userId, sourceType, sourceId })`, so re-submitting the same resume/JD replaces its chunks instead of duplicating them. Deleting a `User` cascades to chunks and reports (GDPR-friendly).

---

## 6. Embeddings Adapter (`src/lib/embeddings.ts`)

```env
EMBEDDING_PROVIDER=local    # active default: free local semantic ONNX (see Doc 03)
EMBEDDING_PROVIDER=hash     # zero-setup offline fallback
EMBEDDING_PROVIDER=ollama   # free real semantic embeddings (local service)
EMBEDDING_PROVIDER=openai   # production semantic embeddings
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_EMBED_MODEL=nomic-embed-text
OPENAI_EMBED_MODEL=text-embedding-3-small
# OPENAI_API_KEY=

# Local cross-encoder reranker (Doc 03)
RERANK_ENABLED=true
RERANK_MODEL=Xenova/ms-marco-MiniLM-L-6-v2
RERANK_DTYPE=q8
RERANK_TOP_N=12
```

| Provider | How it works | Semantic? | Cost | When to use |
|---|---|---|---|---|
| `local` *(active now, see Doc 03)* | Transformers.js ONNX `Xenova/multi-qa-mpnet-base-dot-v1` q8, 768-d | ✅ Yes | ₹0, offline after 105 MB download | Real semantic embeddings with no API key/Ollama |
| `hash` | Signed SHA-256 feature hashing of tokens + bigrams into 768 buckets, L2-normalized | ❌ No (lexical-vector) | ₹0, offline | Zero-setup dev/CI fallback: exercises full pgvector + HNSW + hybrid path with no setup |
| `ollama` | `POST {OLLAMA_BASE_URL}/api/embed` with `nomic-embed-text` | ✅ Yes | ₹0, local | Real semantic demo after `ollama pull nomic-embed-text` |
| `openai` | `POST /v1/embeddings` with `dimensions: 768` | ✅ Yes | Paid | Production-grade embeddings |

**Graceful degradation:** if `local`/`ollama`/`openai` fails or returns wrong dimensions, `embedTexts()` logs a warning, falls back to `hash`, and sets `degraded: true` + `reason`. The API response exposes `retrieval.embeddingProvider` (e.g. `local->hash`) and `retrieval.embeddingDegraded`, so the UI/console is never silently misled.

**Honesty note for interviews:** this doc originally shipped with `hash` as the zero-setup default to prove the pgvector/HNSW plumbing; `hash` is deterministic feature hashing, **not** semantic. Doc 03 upgrades the default to `EMBEDDING_PROVIDER=local` (real 768-d ONNX semantic embeddings, free/offline), while keeping `hash` as the fallback.

---

## 7. Selective LangChain Integration (`src/lib/vector-rag.ts`)

We intentionally did **not** rewrite the whole app in LangChain. Only the RAG pipeline uses it:

```ts
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";

const splitter = new RecursiveCharacterTextSplitter({
  chunkSize: maxChars,          // 900 resume / 700 JD
  chunkOverlap: overlap,        // 120 / 100
  separators: ["\n\n", "\n", ". ", " ", ""],
});
const parts = await splitter.splitText(cleaned); // v1.0.2 returns Promise<string[]>
```

**Why selective?** Simple existing routes (`/api/resume/analyze`, `/api/cover-letter`, etc.) stay plain SDK calls with predictable latency and debuggability. LangChain adds value at the **splitter/retriever/chain boundary**, where standardized `Document` abstractions and future retrievers (PGVector, rerankers) plug in cleanly.

---

## 8. Hybrid Retrieval: Why and How

Vector search alone can miss exact identifiers/skills; lexical search alone misses synonyms. `hybridRetrieveChunks()` now fuses **three independent rankings** with Reciprocal Rank Fusion (upgraded from the earlier `0.65*cosine + 0.35*lexical` weighted blend — see Doc 03):

1. **Candidate narrowing (pgvector HNSW):** embed the query → `ORDER BY embedding <=> $vec::vector LIMIT max(topK*3, 15)` scoped to `(userId, sourceType, sourceId)` and the stored `embeddingProvider` vector space.
2. **Three ranked lists:**
   - `vectorRanking` — cosine similarity (`1 - (embedding <=> query_vector)`) from pgvector.
   - `lexicalRanking` — `scoreChunk(query, content)` exact token overlap + density.
   - `rerankRanking` — a **local cross-encoder** (`Xenova/ms-marco-MiniLM-L-6-v2`, ONNX q8) reads `(query, passage)` jointly for the top `RERANK_TOP_N` (default 12) candidates and outputs sigmoid relevance scores.
3. **Fusion:** `rrfFuse([vectorRanking, lexicalRanking, rerankRanking?])` sums `1/(60 + rank)` per id. Rank-based fusion needs no score normalization between cosine, lexical, and logit scales and no hand-tuned weights. If the reranker fails, RRF degrades to 2 lists; if pgvector fails, `buildHybridContext()` falls back to the lexical MVP.

Return top 5 resume chunks + top 5 JD chunks, serialized with fused `score` into the grounded prompt context.

**Queries used:**
- Resume chunks queried with `targetRole + JD excerpt + top-20 JD keywords`
- JD chunks queried with `targetRole + JD excerpt`

**Fallback chain (3 levels, user never gets a 500 for infra/AI issues):**
```
hybrid pgvector retrieval  ──fail──> lexical chunk retrieval (Doc 01 MVP)
Groq JSON-mode generation  ──fail──> lexical keyword fallback result (source: "fallback")
DB report persistence      ──fail──> warning log, response still returned
```

---

## 9. Persistence & Future Features

- **`DocumentChunk`** — per-user vector index of resume/JD (and future notes, cover letters, interview transcripts). Enables cross-document semantic search.
- **`JdMatchReport`** — every JD match (AI or fallback) is saved with scores, keywords, bullets, questions, retrieval method, embedding provider, and content `sourceId`s.

This unlocks the next features without new architecture:
- `/history` JD match timeline and score trends
- Personalized interview questions built from retrieved resume + past gaps
- Mentor/Roadmap context grounded in the user's documents (same `DocumentChunk` table)
- Resume version comparison by `sourceId`

---

## 10. Environment Variables (complete set for this task)

```env
# Storage: local | s3 | r2
STORAGE_PROVIDER=local
LOCAL_UPLOAD_DIR=.data/uploads

# AWS S3 (kept intact for future)
AWS_REGION=ap-south-1
AWS_S3_BUCKET_NAME=placementprep-ai-hariom-reports
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...

# Cloudflare R2 (optional, kept intact)
# R2_ACCOUNT_ID=
# R2_BUCKET_NAME=
# R2_ACCESS_KEY_ID=
# R2_SECRET_ACCESS_KEY=

# Embeddings: local | hash | ollama | openai (local = active semantic default, Doc 03)
EMBEDDING_PROVIDER=local
LOCAL_EMBED_MODEL=Xenova/multi-qa-mpnet-base-dot-v1
LOCAL_EMBED_DTYPE=q8
EMBEDDING_DIM=768
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_EMBED_MODEL=nomic-embed-text
# OPENAI_API_KEY=

# Existing stack (unchanged)
DATABASE_URL=...   # Neon Postgres with pgvector
REDIS_URL=...
GROQ_API_KEY=...
```

---

## 11. How to Test / Verify

1. `npx prisma migrate deploy` → applies `20261229000000_add_pgvector_document_chunks` (and `npx prisma generate`).
   - Existing Neon DB had no `_prisma_migrations` table → baseline the 3 older migrations with `prisma migrate resolve --applied <name>` first (see §12).
2. `npm run dev` → open `http://localhost:3000/resume` and sign in.
3. **Upload test (local provider):** choose a PDF/TXT → `POST /api/upload/presigned-url` returns `/api/upload/local?key=...` → browser `PUT` returns `200`, file saved in `.data/uploads/users/<clerkUserId>/resumes/`, then browser-local pdfjs/TXT extraction fills the textarea.
   - Or simply paste resume text (skips upload entirely).
4. Paste JD → click **"Match Resume with JD (Hybrid RAG)"**.
5. Verify in the result metadata box:
   - `Retrieval: hybrid-pgvector-langchain-rrf+rerank` (or `-rrf` if reranker unavailable)
   - `Embeddings: local · N chunks in pgvector` (active default; `hash` only if degraded)
   - `rerankUsed: true` in retrieval metadata
   - `Source: ai` (or `fallback` if Groq unavailable)
   - Optional quality harness: `npm run rag:eval` (or `npx tsx scripts/rag-eval.ts --all`) reports MRR, Precision@5, Recall@5 and latency (Doc 03)
6. Verify DB rows:
   ```sql
   SELECT "sourceType", count(*) FROM "DocumentChunk" GROUP BY "sourceType";
   SELECT "targetRole", "matchScore", "retrievalMethod" FROM "JdMatchReport" ORDER BY "createdAt" DESC LIMIT 5;
   ```
7. Semantic embeddings are **already active** (`EMBEDDING_PROVIDER=local`, see `docs/03-semantic-rag-and-personalization.md`). To switch to an Ollama server instead: `ollama pull nomic-embed-text`, set `EMBEDDING_PROVIDER=ollama`, restart dev server. No other code changes.

**Verification already performed in this repo:**
- `npx prisma validate` ✅, `npx prisma migrate deploy` ✅ (Neon `vector 0.8.7`, HNSW index created), `npx prisma generate` ✅
- `npx tsc --noEmit` ✅ and `npx eslint` on all changed files ✅
- Dev smoke test of `buildHybridContext()` + `JdMatchReport` with a temporary DB user:
  ```json
  {"used":true,"method":"hybrid-pgvector-langchain","embeddingProvider":"hash",
   "chunksStored":2,"storedChunks":2,"resumeTopScore":0.3413,
   "jdTopScore":1.1743,"reportId":"...","error":null}
  ```
  (temporary user deleted afterwards via cascade)
- Unauthenticated route checks: `/api/resume/match-jd` → `401 {"error":"Unauthorized. Please login first."}`, `/api/upload/presigned-url` → `401 {"error":"Unauthorized user."}`, `/api/upload/local` → `405` for POST (PUT-only)

---

## 12. Real Errors Encountered & Fixes (Interview Gold)

| Error | Root cause | Fix |
|---|---|---|
| `P3005: The database schema is not empty` on `prisma migrate deploy` | Existing Neon DB had tables created via `db push`, no `_prisma_migrations` history | Ran `prisma migrate resolve --applied` for the 3 existing migrations to baseline, then `migrate deploy` applied only the new migration cleanly |
| `Module not found: Can't resolve 'ws'` from `langsmith/lib/sandbox/ws_execute.mjs` (500 on `/api/resume/match-jd`) | `@langchain/textsplitters` → `@langchain/core` → `langsmith` has an optional dynamic `import("ws")` that Turbopack statically resolves | Installed `ws` (`npm install ws`) so the optional import resolves |
| `Property 'map' does not exist on type 'Promise<string[]>'` in `chunkWithLangChain` | `@langchain/textsplitters@1.0.2` `splitText()` is async | Made `chunkWithLangChain` async and awaited `splitText()` |
| Temporary smoke route returned `404` HTML | Next.js treats `app/_folder` as a **private folder** excluded from routing | Renamed from `__smoke-vector` to `smoke-vector`, verified, then removed the temporary route |
| `FATAL: unexpected Turbopack error` / `ENOSPC: no space left on device` / `Compaction failed` | C: drive dropped to ~0 GB free during `npm install` + Turbopack cache writes; dev server panicked while writing `.js.map` | Cleared `.next` dev cache and ran `npm cache clean --force` (freed ~3 GB, back to ~6.7 GB free) and restarted dev server. Also observed a transient `Can't reach database server` on Neon free-tier compute during the same disk-full incident; DB was reachable again immediately after |
| Earlier stale route `404`s (Doc 01) | Corrupt Turbopack `.next` dev cache | Cleared `.next`, restarted dev server |

---

## 13. Security & Reliability Checklist

- **Auth:** Clerk on every upload and match route; DB rows scoped by `userId` from Clerk `auth()`.
- **Tenant isolation:** every pgvector query filters `userId`, `sourceType`, `sourceId`.
- **Rate limiting:** Redis fixed-window (10 upload URLs / 10 min, 5 JD matches / 5 min).
- **Upload safety:** MIME allowlist, 5 MB limit, sanitized key, path traversal check, no public static serving of `.data/`.
- **Input limits:** `readJsonWithLimit` (160 KB body), 90 KB resume / 30 KB JD text caps.
- **PII:** logs keep error messages only, not raw resume text; `User` deletion cascades to chunks/reports.
- **Resilience:** 3-level fallback chain; DB or embedding outages never break the user-facing JD match response.

---

## 14. Tradeoffs & Next Improvements

- **Embeddings:** started with `hash` for zero-setup dev; now upgraded to free local semantic ONNX (`EMBEDDING_PROVIDER=local`, Doc 03) with `hash` as fallback. Fixed at 768-d so switching providers is config-only.
- **Local disk vs. object storage:** local disk is convenient for dev but not serverless-safe; S3/R2 path is production-ready and preserved.
- **Hybrid fusion (upgraded):** replaced the original 0.65/0.35 weighted blend with **3-way Reciprocal Rank Fusion (k=60)** over cosine, lexical, and local cross-encoder rerank rankings (Doc 03); no hand-tuned weights and no score normalization needed.
- **Delivered (Docs 02 + 03):** local semantic ONNX embeddings, `/history` page + trend chart, RAG-grounded personalized interview questions, local reranker, labeled eval harness (`npm run rag:eval`). Remaining: Ollama/OpenAI side-by-side eval, LangChain `PGVector` retriever + LCEL chain, chunk-level citations.

---

## 15. Interview Talking Points

### 30-second version
> "I upgraded PlacementPrep AI's Resume–JD matcher from lexical RAG-lite to a hybrid RAG pipeline. Resume and JD text are split with LangChain's recursive splitter, embedded into 768-d vectors, stored in Neon Postgres with pgvector + HNSW, and retrieved by fusing cosine similarity, lexical keyword overlap, and a local ONNX cross-encoder reranker with Reciprocal Rank Fusion. Every match report is persisted for future personalization. On the storage side I added a provider abstraction: local disk for zero-billing dev, while the original AWS S3 presigned-URL implementation and a Cloudflare R2 option remain switchable with one env variable."

### 2-minute version
> "The MVP used keyword-overlap retrieval, which fails on synonyms and exact tech-skill variations. Since the project already used Neon Postgres, I enabled pgvector instead of adding a separate vector DB — that avoids another service and bill. I added `DocumentChunk` and `JdMatchReport` via a Prisma migration with an HNSW cosine index, and an embeddings adapter supporting local Ollama `nomic-embed-text`, OpenAI, and a deterministic 768-d hash embedder for zero-setup local dev. LangChain is integrated selectively: only `RecursiveCharacterTextSplitter` in the RAG pipeline, so existing simple endpoints stay plain SDK calls. Retrieval is hybrid — pgvector cosine narrows candidates, then lexical overlap re-ranks so exact skills aren't lost. I also decoupled storage: the RAG pipeline consumes extracted text, while the upload layer supports local disk today and AWS S3 / Cloudflare R2 via `STORAGE_PROVIDER`, so there's no vendor lock-in and no code rewrite when billing returns. Everything has a fallback chain so DB, embedding, or LLM outages degrade gracefully instead of returning 500."

### Likely follow-ups

| Question | Short answer |
|---|---|
| "Why pgvector instead of Pinecone/Weaviate?" | Already on Neon Postgres; avoids another service/cost, joins with user data, HNSW index handles scale, easy to migrate later. |
| "Why hybrid instead of pure vector?" | Embeddings miss exact identifiers (library names, acronyms); fusing cosine + lexical + a local cross-encoder via RRF preserves exact keyword precision while adding semantic understanding. |
| "Why did you baseline Prisma migrations?" | Existing DB was created with `db push`; `migrate resolve --applied` brought it into the migration history without dropping data. |
| "Why LangChain only for splitting?" | Avoids framework lock-in and keeps latency/debugging predictable; standard splitter gives clean chunk boundaries and overlaps, and retriever/chain layers can be adopted incrementally. |
| "What happens when Ollama is not installed?" | Ollama is optional; the active default is built-in local ONNX (`EMBEDDING_PROVIDER=local`, Doc 03). If any embedding provider fails, `embedTexts()` falls back to the 768-d hash vectorizer and marks `embeddingDegraded: true` so the pipeline still works. |
| "Is local disk okay for production?" | No — serverless/ephemeral FS. That's why AWS S3 + R2 presigned-URL paths remain intact; switching is a single env var. |
| "How do you prevent one user seeing another's chunks?" | Every insert and vector query is scoped by `userId` derived from Clerk `auth()`, plus `sourceType`/`sourceId` filters; `onDelete: Cascade` removes all data on user deletion. |
