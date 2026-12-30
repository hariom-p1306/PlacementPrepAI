# 04 - PlacementPrep AI: Semantic RAG + Personalization — Hinglish Guide

> Ye doc poori RAG upgrade ko **simple Hinglish** me samjhata hai: kya banaya, kyun banaya, kaise chalao, aur interview me kya bolna hai.
> Detailed engineering docs: `docs/01-resume-jd-rag-matcher.md` (MVP), `docs/02-pgvector-langchain-hybrid-rag.md` (pgvector + LangChain + storage), `docs/03-semantic-rag-and-personalization.md` (semantic embeddings + history + personalization + RRF/rerank/eval).

---

## 1. Ek line me kya hua?

Pehle app sirf **keyword matching** karti thi (exact words milte to score, synonym samajh nahi aata tha). Ab app **real semantic search** karti hai: resume aur JD ko local AI model se numbers (vectors) me badal kar Postgres me save karti hai, phir **cosine + keywords + local reranker** teeno ko mila kar best chunks nikalti hai. Saath me **JD match history**, **score trend graph**, aur **personalized interview questions** bhi add hue — sab **bina kisi naye paid account ya billing** ke.

---

## 2. Pehle vs Ab

| Pehle (Doc 01) | Ab (Docs 02–04) |
|---|---|
| Sirf exact keyword overlap (`scoreChunk`) | Local ONNX semantic embeddings (`multi-qa-mpnet-base-dot-v1`, 768-d) + pgvector HNSW |
| Har match result vanish ho jata tha | `JdMatchReport` + `DocumentChunk` Postgres me persist, `/history` UI |
| Upload AWS S3 par dependent (billing khatam → 403) | `STORAGE_PROVIDER=local` → `.data/uploads`; S3/R2 code **waise hi intact**, ek env line se switch |
| Simple lexical ranking | **3-way RRF**: cosine + lexical + local cross-encoder reranker |
| Retrieval quality "lagta hai theek hai" | Labeled eval harness: `npm run rag:eval` → MRR, Precision@5, Recall@5 |

---

## 3. Architecture — data kaise flow karta hai?

```text
User (/resume par resume + JD paste ya upload)
   │
   ▼
POST /api/resume/match-jd
   ├── Clerk login check + Redis rate limit
   ├── LangChain RecursiveCharacterTextSplitter → chhote chunks
   ├── embedTexts() → local ONNX model se 768-d vectors (.data/models me cache)
   ├── ingestDocumentChunks() → Neon Postgres "DocumentChunk" (vector(768) + HNSW index)
   │     aur metadata me likha: { embeddingProvider: "local" }
   ├── hybridRetrieveChunks() → 3 rankings:
   │     1) pgvector cosine      (semantic nearest neighbours)
   │     2) lexical scoreChunk   (exact skills/keywords miss na hon)
   │     3) local cross-encoder  (query + passage ko saath padhkar score, top 12)
   │     → rrfFuse() = sum of 1/(60 + rank)   [weights nahi, normalization nahi]
   ├── Groq JSON mode → match score, gaps, bullets, questions
   ├── JdMatchReport save (best-effort)
   └── Response me retrieval metadata: method, embeddingProvider, vectorSpace, rerankUsed
   │
   ▼
/history  →  KPI cards + SVG trend chart + report timeline
        →  "Generate Questions" → /api/interview/personalized
              (latest report ke gaps + retrieved chunks se grounded questions)
```

**Important design point:** RAG pipeline ko file se matlab nahi, **extracted text** se matlab hai. Isliye storage (local / S3 / R2) aur RAG (chunking / embeddings / pgvector) ek-dusre se bilkul alag hain.

---

## 4. Key decisions — kyun aise kiya?

1. **Local ONNX embeddings (`EMBEDDING_PROVIDER=local`)**
   - Naya API key / Ollama install / credit card nahi chahiye.
   - Model: `Xenova/multi-qa-mpnet-base-dot-v1` q8 (~105 MB), CPU par chalta hai, pehli baar download ke baad `.data/models` me cache rehta hai.
   - **768 dimensions** isliye kyunki existing `vector(768)` column + HNSW index change nahi karna pada (Ollama `nomic-embed-text` aur OpenAI `text-embedding-3-small` bhi 768-d me fit hote hain).

2. **Vector-space isolation (bohot zaroori bug avoidance)**
   - `hash` vectors aur `local` semantic vectors ek hi column me rehte hain, par unke coordinates **compare karne layak nahi** hote.
   - Har chunk ke `metadata.embeddingProvider` me tag likha jata hai. Query se pehle same tag resolve karke **usi provider se query embed** karte hain aur SQL me filter lagate hain: `metadata->>'embeddingProvider' = <provider>`.
   - Isliye `local → hash` fallback ya provider switch ke baad bhi garbage cosine scores nahi aate. API me `embeddingProvider: "local->hash"` aur `embeddingDegraded: true` dikhata hai, to kuch chhupa nahi.

3. **RRF + cross-encoder reranker (0.65/0.35 weights ki jagah)**
   - Bi-encoder (pgvector) query aur passage ko alag-alag embed karta hai, isliye fine-grained match miss ho sakta hai.
   - Cross-encoder (`Xenova/ms-marco-MiniLM-L-6-v2`, q8 ONNX) query+passage ko **saath** padhkar better score deta hai — par slow hai, isliye sirf top `RERANK_TOP_N=12` par chalata hai.
   - Teeno rankings (cosine, lexical, rerank) ko **Reciprocal Rank Fusion** se milate hain: `1/(60 + rank)`. Isme alag-alag score scales ko normalize karne ya weights tune karne ki zarurat nahi.
   - Reranker fail ho to automatically 2-way RRF; pgvector fail ho to lexical MVP fallback — user ko kabhi 500 nahi milta.

4. **Local storage, S3 intact**
   - `STORAGE_PROVIDER=local` → browser `PUT /api/upload/local?key=...`, file `.data/uploads/users/<clerkId>/resumes/` me (public nahi).
   - Clerk auth, MIME allowlist (PDF/TXT/DOCX), 5 MB cap, path-traversal check — S3/R2 jaisa hi security.
   - AWS S3 aur Cloudflare R2 poora code preserved; kabhi billing wapas aaye to sirf `.env.local` me `STORAGE_PROVIDER=s3` kar do.

5. **Personalization saved data se**
   - Latest `JdMatchReport` ke `missingKeywords` / `gaps` / `strengths` + `resumeSourceId` / `jdSourceId` lekar top-3 resume aur top-3 JD chunks retrieve karte hain.
   - Prompt me sirf ye evidence dete hain → Groq se tailored questions; Groq na ho to deterministic fallback jo har question ka `basis` (`JD gap`, `Saved report gap`, `Retrieved resume chunk`, `Strength validation`) batata hai.

---

## 5. Files — kahan kya hai?

| File | Kaam |
|---|---|
| `src/lib/embeddings.ts` | `local` / `ollama` / `openai` / `hash` providers, fallback, query vector-space matching |
| `src/lib/vector-rag.ts` | LangChain splitter, ingest, 3-way RRF + rerank retrieval, `buildHybridContext` |
| `src/lib/rag-metrics.mjs` | Pure `rrfFuse()`, MRR, Precision@k, Recall@k |
| `src/lib/reranker.ts` | Local ONNX cross-encoder (fail-safe singleton) |
| `src/lib/rag-eval.ts`, `scripts/rag-eval.ts` | Labeled eval corpus + `npm run rag:eval` CLI |
| `tests/rag-metrics.test.mjs` | 10 unit tests (fusion + metrics) |
| `src/lib/personalized-interview.ts`, `src/app/api/interview/personalized/route.ts` | Personalized question generation + API |
| `src/app/api/history/route.ts`, `src/app/history/page.tsx` | History API + timeline/graph UI |
| `src/lib/s3.ts`, `src/lib/upload-policy.ts`, `src/app/api/upload/local/route.ts`, `src/lib/upload-to-s3.ts` | Pluggable storage (local/S3/R2) |
| `prisma/schema.prisma`, `prisma/migrations/20261229000000_add_pgvector_document_chunks/` | `DocumentChunk` (pgvector + HNSW), `JdMatchReport` |
| `next.config.ts` | `serverExternalPackages` for ONNX native modules |
| `.env.local` | `STORAGE_PROVIDER=local`, `EMBEDDING_PROVIDER=local`, rerank settings, AWS keys (future) |

---

## 6. Env variables (`.env.local`)

```env
STORAGE_PROVIDER=local
LOCAL_UPLOAD_DIR=.data/uploads

EMBEDDING_PROVIDER=local
EMBEDDING_DIM=768
LOCAL_EMBED_MODEL=Xenova/multi-qa-mpnet-base-dot-v1
LOCAL_EMBED_DTYPE=q8

RERANK_ENABLED=true
RERANK_MODEL=Xenova/ms-marco-MiniLM-L-6-v2
RERANK_DTYPE=q8
RERANK_TOP_N=12

DATABASE_URL=...   # Neon Postgres + pgvector
GROQ_API_KEY=...
REDIS_URL=...

# Future switch (keys already present, code untouched):
# STORAGE_PROVIDER=s3
# EMBEDDING_PROVIDER=ollama | openai | hash
```

**.env.local badalne ke baad dev server restart karna mat bhoolna!**

---

## 7. Kaise test karein?

```bash
npm test                          # dashboard-metrics + 10 rag-metrics unit tests
npx tsc --noEmit                  # TypeScript check
npm run lint                      # ESLint
npm run rag:eval                  # fast default eval (hash, rerank on/off)
npx tsx scripts/rag-eval.ts --all # hash vs local semantic + rerank on/off
# Windows PowerShell me npm ke saath '--' args kabhi-kabhi eat ho jate hain,
# isliye flags ke liye direct `npx tsx scripts/rag-eval.ts --hash` use karo.
npm run dev                       # http://localhost:3000
```

UI test:
1. `/resume` → resume + JD paste karo → **"Match Resume with JD (Hybrid RAG)"**.
   - Pehli baar ~105 MB embedding model + ~90 MB reranker download hoga (thoda wait).
   - Result metadata me `Retrieval: hybrid-pgvector-langchain-rrf+rerank`, `Embeddings: local`, `rerankUsed: true` dikhna chahiye.
2. `/history` (Navbar → **JD History**) → KPI cards, trend chart, expandable reports.
   - **Generate Questions** → personalized questions with `groundedIn` provenance.

DB check:
```sql
SELECT "metadata"->>'embeddingProvider' AS space, "sourceType", count(*)
FROM "DocumentChunk" GROUP BY 1, 2;
SELECT "targetRole", "matchScore", "retrievalMethod", "embeddingProvider"
FROM "JdMatchReport" ORDER BY "createdAt" DESC LIMIT 5;
```

`npm run rag:eval` real DB par temporary user banata hai, eval chalaata hai, aur `finally` me cascade-delete kar deta hai — koi garbage data nahi bachta.

---

## 8. Troubleshooting (jo actually face hua)

| Problem | Reason | Fix |
|---|---|---|
| `403 InvalidAccessKeyId` upload par | AWS billing khatam | `STORAGE_PROVIDER=local` (already active); S3 tab switch jab valid keys hon |
| `Can't reach database server` | Neon free-tier cold start / network hiccup | Dobara request bhejo; code me 3-level fallback hai |
| `ENOSPC` / Turbopack fatal error | C: drive full (`npm` + `.next` cache) | `npm cache clean --force`, `.next` delete, dev server restart |
| Model load fail / slow first request | RAM kam ya pehli baar ~195 MB model download | Dev server restart karo, RAM free karo; `.data/models` cache reuse hoti hai |
| `rerankUsed: false` | Reranker unavailable ya `RERANK_ENABLED=false` | Retrieval chalta rehta hai (2-way RRF); console warning dekho |
| `embeddingProvider: "local->hash"` | ONNX load fail → hash fallback | RAM/disk check, phir retry; degraded flag API me clearly dikhta hai |

---

## 9. Interview me kya bolna hai (Hinglish)

**30 second:**
> "Maine PlacementPrep AI ka lexical RAG ko real semantic RAG me upgrade kiya. LangChain se chunks banate hain, local ONNX MPNet model se 768-d embeddings bana kar Neon Postgres ke pgvector + HNSW me save karte hain, aur cosine, lexical overlap aur local cross-encoder reranker ko Reciprocal Rank Fusion se combine karte hain. Har vector ko provider tag se isolate kiya hai, match reports persist hote hain, aur `/history` + personalized interview questions usi data par chalate hain — sab free local stack par, bina naye paid account ke."

**Agar poochein "Why RRF, why not fixed weights?"**
> "Cosine, keyword overlap aur cross-encoder logits teeno alag scales par hote hain. RRF rank-based hai: `1/(60+rank)` join karta hai, to normalization ya weight tuning nahi karni padti, aur reranker fail ho to gracefully 2 lists par aa jata hai."

**Agar poochein "Quality kaise verify ki?"**
> "Labeled eval corpus banaya jisme synonym-gap queries hain ('containerized workloads' → 'Kubernetes'), aur `npm run rag:eval` se real pgvector pipeline par MRR, Precision@5, Recall@5 aur latency compare kiye hash vs local aur rerank on vs off ke liye."

---

*Last updated: 30 Dec 2026 — RRF + local cross-encoder reranker + eval harness + docs 02/03/04.*
