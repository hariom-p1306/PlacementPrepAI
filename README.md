# PlacementPrep AI

AI-powered placement preparation platform that helps students practice interviews, analyze resumes against job descriptions, and track progress in one workspace.

**Live Demo:** https://placement-prep-ai-ft14.vercel.app/  
**GitHub:** https://github.com/hariom-p1306/PlacementPrepAI  
**Demo Video:** _Add 60-90 sec walkthrough link here (Loom/YouTube)_

## Demo

| Landing | Interview Session |
|---|---|
| <img src="docs/screenshots/landing.png" alt="Landing page" width="100%" /> | <img src="docs/screenshots/interview-session.png" alt="Interview session" width="100%" /> |

| AI Feedback (Score + Tips) | Resume / JD Match |
|---|---|
| <img src="docs/screenshots/interview-feedback.png" alt="AI feedback" width="100%" /> | <img src="docs/screenshots/jd-match.png" alt="Resume JD match" width="100%" /> |

| Dashboard | Interview History |
|---|---|
| <img src="docs/screenshots/dashboard.png" alt="Dashboard" width="100%" /> | <img src="docs/screenshots/history.png" alt="Interview history" width="100%" /> |
## What This Project Solves

- **Scattered prep workflow:** brings interview practice, resume analysis, JD matching, roadmap, mentor chat, and tracking into one product.
- **Unclear interview feedback:** generates interview questions and evaluates answers with scores, strengths, weaknesses, and improvement tips.
- **Resume/JD mismatch:** compares resume content with a target role/JD and highlights gaps, missing keywords, and next actions.
- **No measurable progress:** stores attempts/history so users can track improvement over time.

## AI / Engineering Highlights

- **LLM interview workflow (Groq):** question generation + structured answer evaluation (`score`, strengths, weaknesses, improvement tips, ideal answer).
- **RAG-style Resume/JD matching:** chunks resume/JD content, creates embeddings, stores vectors in Postgres (`pgvector`), retrieves relevant context, then generates grounded results.
- **Hybrid retrieval:** vector similarity + lexical matching + RRF fusion (with reranker support) for better context selection.
- **Embedding provider flexibility:** `local` (ONNX), `ollama`, `openai`, with safe `hash` fallback when semantic embeddings are unavailable.
- **Production-oriented backend:** Clerk auth, request validation, rate limiting (Redis/Upstash), timeouts, and fallback handling for AI failures.
- **Personalized interview flow:** live-room/personalized interview questions can use resume/JD context.

## Key Features

### AI Mock Interview
- DSA / HR / DBMS / OOPS interview practice.
- Topic + difficulty + question-count based setup.
- AI evaluation with actionable feedback and ideal answer.
- Interview history and session tracking.
- Live interview room (speech/webcam supported UI flow).

### Resume Analyzer + JD Match
- Resume analysis with ATS-style feedback.
- Resume vs JD match score, matched/missing keywords, strengths/gaps.
- Grounded suggestions using retrieved resume/JD chunks.
- Resume/JD match history.

### Practice & Planning
- Company prep tracks and timed/section test attempts.
- AI roadmap generator.
- AI mentor chat.
- Cover letter generator.
- Dashboard for progress and weak-area tracking.

## Tech Stack

| Category | Technologies |
|---|---|
| Frontend | Next.js (App Router), React, TypeScript, Tailwind CSS |
| Backend | Next.js API Routes |
| AI / LLM | Groq API (chat completions) |
| RAG | LangChain text splitter, embeddings, pgvector (Neon/Postgres), hybrid retrieval (RRF) |
| Embeddings | Local ONNX (`@huggingface/transformers`), Ollama, OpenAI, hash fallback |
| Auth | Clerk |
| Database | PostgreSQL + Prisma |
| Vector Storage | `pgvector` (`DocumentChunk` embeddings) |
| Caching / Rate Limiting | Redis / Upstash |
| File Storage | Local uploads, AWS S3 presigned uploads, Cloudflare R2 (configurable) |
| State / UI | Zustand, Recharts |
| Testing / Tooling | Node test runner, TSX scripts, ESLint |
| Deployment | Vercel, Docker |

## System Architecture

```mermaid
flowchart TD
    U[User] --> FE[Next.js Frontend]
    FE --> API[Next.js API Routes]

    API --> AUTH[Clerk Auth]
    API --> RL[Redis / Upstash\nRate Limit + Cache]
    API --> DB[(PostgreSQL + Prisma)]
    API --> V[(pgvector DocumentChunks)]
    API --> LLM[Groq LLM API]
    API --> STORE[Storage\nLocal / S3 / R2]

    subgraph RAG[Resume/JD RAG Flow]
      C[Chunk Text\nLangChain Splitter] --> E[Generate Embeddings]
      E --> V
      Q[Query + Resume/JD Context] --> R[Hybrid Retrieve\nVector + Lexical + RRF]
      V --> R
      R --> P[Grounded Prompt]
      P --> LLM
    end

    API --> RAG
    DB --> DASH[Dashboard / History]
    DASH --> FE
```

## Main API Routes

| Route | Purpose |
|---|---|
| `/api/interview/generate` | Generate interview question (DSA bank / LLM) |
| `/api/interview/evaluate` | Evaluate answer and return structured feedback |
| `/api/interview/live-room` | Start/resume live interview room flow |
| `/api/interview/personalized` | Personalized interview questions (resume/JD grounded) |
| `/api/interview/history` | Fetch interview history |
| `/api/interview/run-code` | Run coding interview code (DSA flow) |
| `/api/resume/analyze` | Resume analysis |
| `/api/resume/match-jd` | Resume vs JD match (RAG-grounded context) |
| `/api/resume/history` | Resume/JD report history |
| `/api/dashboard` | Dashboard metrics |
| `/api/roadmap` | Roadmap generation |
| `/api/mentor` | Mentor chat |
| `/api/cover-letter` | Cover letter generation |
| `/api/tracks` / `/api/tests/*` | Company tracks and test attempts |
| `/api/upload/presigned-url` / `/api/upload/local` | File upload flows |

## Project Structure

```text
PlacementPrepAI/
├── docs/                     # Notes, guides, PDFs
├── prisma/
│   └── schema.prisma         # DB schema (users, interviews, resume/JD, chunks)
├── public/                   # Static assets
├── scripts/                  # Utility/evaluation scripts (e.g. rag-eval)
├── src/
│   ├── app/                  # Next.js pages + API routes
│   │   ├── api/              # Backend route handlers
│   │   ├── interview/        # Interview UI pages
│   │   ├── resume/           # Resume UI
│   │   ├── dashboard/        # Dashboard UI
│   │   └── ...               # roadmap, mentor, cover-letter, tracks, tests
│   ├── components/           # Reusable UI components
│   ├── features/             # Feature state/types (e.g. interview store)
│   ├── hooks/                # Custom hooks (timer, speech, webcam)
│   ├── lib/                  # DB/AI/RAG/rate-limit/helpers
│   └── data/                 # Static question data
├── tests/                    # Test files
├── docker-compose.yml
├── Dockerfile
└── package.json
```

## Local Setup

### 1. Clone and install
```bash
git clone https://github.com/hariom-p1306/PlacementPrepAI.git
cd PlacementPrepAI
npm install
```

### 2. Configure environment
Create `.env.local` (do not commit secrets):

```env
# App / AI
GROQ_API_KEY=your_groq_api_key

# Clerk
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=your_clerk_publishable_key
CLERK_SECRET_KEY=your_clerk_secret_key

# Database / Redis
DATABASE_URL=your_postgresql_database_url
REDIS_URL=your_redis_url

# Storage (optional depending on mode)
STORAGE_PROVIDER=local
LOCAL_UPLOAD_DIR=.data/uploads
AWS_REGION=your_aws_region
AWS_ACCESS_KEY_ID=your_aws_access_key_id
AWS_SECRET_ACCESS_KEY=your_aws_secret_access_key
AWS_S3_BUCKET_NAME=your_s3_bucket_name

# Embeddings (optional)
EMBEDDING_PROVIDER=local
EMBEDDING_DIM=768
```

### 3. Start services (if using Docker)
```bash
docker compose up -d
```

### 4. Prisma setup
```bash
npx prisma generate
npx prisma migrate deploy
```

### 5. Run app
```bash
npm run dev
```
Open `http://localhost:3000`.

## Performance Optimization (Measured)

Optimized frequently used backend APIs by reducing redundant DB work and parallelizing independent queries.

| API Endpoint | Before | After | Improvement |
|---|---:|---:|---:|
| Dashboard | 150.75 ms | 63.21 ms | 58.1% |
| Interview History | 875.79 ms | 78.81 ms | 91.0% |
| Resume History | 1170.65 ms | 77.86 ms | 93.3% |

**Method:** local Next.js production build, 1 warm-up + 30 measured requests per endpoint (same authenticated session). Results may vary in production.

Detailed notes: [API Performance Optimization Guide](docs/API-Optimization-Interview-Guide.pdf)

## Future Improvements

- Better RAG evaluation dataset and quality metrics dashboard.
- Background jobs/queue for ingestion and heavy AI tasks.
- More observability (tracing/logging for LLM + retrieval latency).
- Prompt versioning and guardrails.
- Stronger role-based interview personalization and feedback rubrics.

## Author

**Hariom Patel**  
GitHub: https://github.com/hariom-p1306  
LinkedIn: https://www.linkedin.com/in/hariom-patel-dev  
Portfolio: https://future-fs-01-ten-ashen.vercel.app/

