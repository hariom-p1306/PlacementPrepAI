# 01 - Resume + JD Matcher (RAG-lite MVP)

## 1. Problem / Goal
The existing resume analyzer gave mostly generic feedback. For placements, students usually apply to a specific JD and need to know:
- How well does my resume match this JD?
- Which JD keywords/skills are missing?
- How can I rewrite bullets for this role?
- What interview questions are likely from this JD + my gaps?

**Goal:** Add a JD-specific resume matching feature using a RAG-style pipeline (retrieve relevant resume/JD context, then generate grounded feedback with Groq).

## 2. What I Built (MVP - implemented now)
### User-facing feature (Resume page)
- Added a new button: **"Match Resume with JD (RAG)"** on `/resume`.
- User pastes/uploads resume text + pastes Job Description.
- UI shows:
  - JD match %, ATS estimate, skills match, keyword match
  - matched/missing keywords
  - strengths for this JD
  - gaps/improvements
  - suggested resume bullets
  - JD-based interview questions
  - retrieval debug info (chunks used, method, source)

### Backend/API
- New endpoint: `POST /api/resume/match-jd`
- Input:
  ```json
  {
    "resumeText": "...",
    "jobDescription": "...",
    "targetRole": "Full Stack Developer",
    "resumeS3Key": "optional"
  }
  ```
- Output (JSON): scores, matched/missing keywords, strengths, gaps, suggested bullets, interview questions, summary, retrieval metadata.

### Files added/changed
- `src/lib/rag.ts` (new) - text cleaning, chunking, keyword extraction, lexical retrieval, context block builder.
- `src/app/api/resume/match-jd/route.ts` (new) - auth, rate limit, validation, retrieval, Groq prompt, fallback, JSON response.
- `src/app/resume/page.tsx` (changed) - JD match button/state/UI rendering.
- `docs/01-resume-jd-rag-matcher.md` (this doc).

## 3. Architecture / Flow (MVP)
```text
Resume text + JD text (UI)
  -> POST /api/resume/match-jd
  -> Clerk auth + rate limit + body validation
  -> clean + chunk resume/JD
  -> lexical retrieval (top-k relevant chunks)
  -> build grounded context block
  -> Groq LLM (strict JSON response)
  -> normalize/fallback result
  -> UI renders JD-specific feedback
```

### Why this is called "RAG-lite MVP"
This version implements the **R**etrieval + **A**ugmented **G**eneration flow, but retrieval is currently **lexical (keyword-overlap scoring)** instead of embedding vectors in a vector DB.
- Good for: fast MVP, no extra infra, explains RAG pipeline clearly.
- Next upgrade: replace/augment lexical retrieval with embeddings + pgvector (true semantic RAG).

## 4. How it works (implementation details)

### Chunking (`src/lib/rag.ts`)
- Cleans text (whitespace/newlines).
- Splits by paragraphs/line breaks.
- Packs into chunks with configurable size/overlap.
  - Resume chunks: ~900 chars, 120 overlap
  - JD chunks: ~700 chars, 100 overlap
- Stores chunk metadata: `id`, `source` (`resume`/`jd`), `text`, `score`.

### Retrieval (`src/lib/rag.ts`)
- Tokenizes query and chunks (basic normalization + stopword filtering).
- Scores chunks by lexical overlap ratio + small density bonus.
- Selects top-k chunks:
  - top 5 JD chunks
  - top 5 resume chunks
- Builds a context block with chunk IDs/scores for the LLM prompt.

### Grounded generation (`route.ts`)
- Sends only retrieved context + target role + keyword hints to Groq (`openai/gpt-oss-20b`).
- Uses strict JSON schema in prompt **and** `response_format: { type: "json_object" }` (Groq/OpenAI-compatible JSON mode).
- Parses/normalizes response (clamps scores, validates arrays/strings).
- Fallback result is returned when Groq key is missing or AI output is invalid/unavailable (HTTP 200 with `source: "fallback"`, never a 500 for AI output issues).

## 5. Security & Reliability (kept consistent with project)
- **Auth:** Clerk `auth()` required.
- **Rate limit:** Redis fixed-window limiter (`ai-api`, default 5 requests / 5 min; env override supported).
- **Validation:** JSON body size limit (`readJsonWithLimit`), required fields, max text lengths.
- **Fallback:** lexical fallback result when AI is unavailable.
- **Error handling:** safe JSON parsing and normalized response shape.
- **Privacy note:** resume/JD text can contain PII; keep logs minimal and avoid storing raw prompts unnecessarily.

## 6. How to test (manual)
1. Start app (`npm run dev`) and sign in.
2. Open `/resume`.
3. Upload/paste resume text.
4. Paste a Job Description.
5. Click **"Match Resume with JD (RAG)"**.
6. Verify:
   - scores render
   - matched/missing keywords appear
   - suggested bullets/questions appear
   - retrieval metadata shows chunk counts
7. Test edge cases:
   - no JD -> button disabled + message shown
   - no resume -> validation alert
   - very large input -> 413/validation error
   - missing `GROQ_API_KEY` -> fallback result (`source: fallback`)

## 7. Tradeoffs / Decisions
- **Lexical retrieval first (not pgvector yet):** fastest way to ship a working RAG-style feature without new DB migration/embedding infra.
- **No new dependencies:** implemented chunking/retrieval in-house for MVP; easy to replace with LangChain splitter/retriever later.
- **Groq kept for generation:** matches existing project architecture.
- **No persistence yet for JD match results:** kept scope small; next step is saving match reports for history/dashboard/personalization.

## 8. Challenges & Fixes (to mention in interview)
- **Challenge:** LLM responses can be messy/non-JSON (`"No valid JSON object found in AI response."` caused a 500 during first live test).
  - **Fix:** enabled Groq JSON mode (`response_format: { type: "json_object" }`), kept strict JSON prompt + brace extraction + normalization, and moved AI errors into a graceful lexical fallback response instead of failing the request.
- **Challenge:** After hybrid retrieval increased prompt size, Groq `openai/gpt-oss-20b` (a reasoning model) returned `json_validate_failed` with `failed_generation: ''` → user saw `source: "fallback"`.
  - **Fix:** removed system prompt (Groq recommends all instructions in user message), set `reasoning_effort: "low"`, `include_reasoning: false`, `max_completion_tokens: 4000` (retry with 6000 + smaller top-3 context if empty), and normalized 0–1 ratio scores to 0–100. Verified direct Groq call returns valid JSON with real scores/keywords.
- **Challenge:** S3 presigned URL failed with `Error: Region is missing` (`POST /api/upload/presigned-url` 500) because `.env.local` had no `AWS_REGION`.
  - **Fix:** `src/lib/s3.ts` now exposes `getS3ConfigError()` / `getS3Client()` with explicit config checks (region, bucket, credentials) and a clear error message; the upload API returns that message to the UI, and the resume page alert displays the underlying error.
  - **Env fix applied:** added `AWS_REGION=ap-south-1` to `.env.local` (matching `AWS_S3_BUCKET_NAME=placementprep-ai-hariom-reports`) and verified presigned URL generation succeeds locally.
- **Challenge:** After fixing the region, presigned URL returned 200 but browser `PUT` to S3 returned 403.
  - **Diagnosis:** reproduced the exact signed `PUT` server-side; S3 replied `<Code>InvalidAccessKeyId</Code>` — the AWS access key in `.env.local` is rotated/deleted or belongs to another account.
  - **Fix:** `src/lib/upload-to-s3.ts` now surfaces the HTTP status and S3 `<Code>/<Message>` from the failed PUT instead of a generic error. Action needed: generate fresh IAM credentials with `s3:PutObject` on `placementprep-ai-hariom-reports`, and ensure bucket CORS allows `PUT` from `http://localhost:3000`.
- **Challenge:** Next.js dev Turbopack cache went stale — every `/api/*` route returned `404` with an HTML page, so `presignedRes.json()` threw `SyntaxError: Unexpected token '<'`.
  - **Fix:** cleared `.next` and restarted `npm run dev` (verified `/api/upload/presigned-url` now returns `401 {"error":"Unauthorized user."}` instead of HTML 404). Also made `src/lib/upload-to-s3.ts` parse the presigned response defensively so non-JSON HTML responses produce a clear HTTP-status error instead of a JSON parse crash.
- **Challenge:** Large resume/JD can create noisy prompts.
  - **Fix:** chunking + top-k retrieval so only relevant context is sent.
- **Challenge:** Feature needed to fit existing auth/rate-limit patterns.
  - **Fix:** reused existing Clerk + `rateLimit` + `readJsonWithLimit` patterns.

## 9. Next Steps (to make this "full RAG + Vector + LangChain")
1. **pgvector in PostgreSQL**
   - Enable `vector` extension.
   - Add `DocumentChunk` table (userId, sourceType, sourceId, content, metadata, embedding).
2. **Embeddings pipeline**
   - Add embedding provider adapter (OpenAI/Gemini/Ollama etc.).
   - Store embeddings for resume/JD chunks.
3. **Semantic retrieval**
   - Query embedding -> top-k vector search (with user/source filters).
   - Optional hybrid retrieval (keyword + vector).
4. **LangChain integration (selective)**
   - Use LangChain for loaders/splitters/retrievers/chains where useful.
   - Keep simple existing endpoints as plain SDK calls.
5. **Persist & personalize**
   - Save JD match reports in DB.
   - Use retrieved user history + resume/JD matches in interview generation/evaluation.
6. **Evaluation**
   - Add test cases for schema validity, retrieval quality, and latency.

## 10. Interview Talking Points

### 30-second version
"I added a Resume-JD matcher to PlacementPrep AI. I built a RAG-style pipeline that chunks resume and JD text, retrieves the most relevant chunks, and sends grounded context to Groq to generate JD-specific match scores, missing keywords, resume bullet suggestions, and interview questions. I also added auth, rate limiting, validation, and fallback handling."

### 2-minute version
"The existing resume analyzer was generic, so I started with a JD-specific matcher because it gives high product value and fits the codebase. I implemented an MVP RAG pipeline: text cleaning/chunking, top-k retrieval, and grounded LLM generation via a new API route. I kept the design consistent with the project by reusing Clerk auth, Redis rate limiting, and strict JSON response normalization. I called it RAG-lite because retrieval is lexical for now; the next step is pgvector embeddings + semantic retrieval and selective LangChain orchestration. This sets up personalization for interview questions and mentor responses later."

## 11. Storage Provider Switch (local | AWS S3 | Cloudflare R2)
`src/lib/s3.ts` provides a provider abstraction so the **complete AWS S3 implementation remains untouched** while allowing free local disk (dev/demo) or Cloudflare R2 (free tier) instead. No route/UI code changes are needed to switch.

```env
STORAGE_PROVIDER=local   # active now: free local disk (.data/uploads)
STORAGE_PROVIDER=s3      # default provider: original AWS S3 path
STORAGE_PROVIDER=r2      # Cloudflare R2 (free tier, S3-compatible)
```

- **Local (`local`):** `LOCAL_UPLOAD_DIR` (default `.data/uploads`) + `src/app/api/upload/local/route.ts` (Clerk auth, same 5 MB/MIME/key-ownership checks, path traversal blocked, gitignored). Zero billing/card needed. Dev-only (not serverless-safe).

- **AWS S3 (`s3`):** `AWS_REGION`, `AWS_S3_BUCKET_NAME`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`
- **Cloudflare R2 (`r2`):** `R2_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`
  - endpoint: `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com`, region `auto`
  - same `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` (60s `PutObject` signed URL)
  - R2 bucket needs CORS allowing `PUT` from `http://localhost:3000` with `Content-Type` header

**Why this design (interview point):** *"The upload layer targets the S3-compatible API, so we switch between AWS S3 and Cloudflare R2 via environment variables only — no code rewrite, no vendor lock-in. It also lets the demo keep working on a free tier when AWS billing is paused."*

Docs: [R2 + AWS SDK v3](https://developers.cloudflare.com/r2/examples/aws-sdk-js-v3/) | [R2 CORS](https://developers.cloudflare.com/r2/buckets/cors/)

## 12. Current Status
- [x] MVP API implemented (`/api/resume/match-jd`)
- [x] Retrieval/chunking utility implemented
- [x] Resume page UI integration implemented
- [x] Interview documentation created
- [x] Storage provider switch: `local` (active) | `s3` (preserved) | `r2` (ready)
- [x] pgvector + embeddings + hybrid retrieval + LangChain splitter + match report persistence → see **`docs/02-pgvector-langchain-hybrid-rag.md`**
- [x] Real local semantic embeddings, JD match history/trends, RAG-grounded personalized interview questions → see **`docs/03-semantic-rag-and-personalization.md`**
