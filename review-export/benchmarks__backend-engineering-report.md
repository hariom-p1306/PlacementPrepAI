# PlacementPrep AI Backend Engineering Report

Audit and implementation date: 2026-12-17  
Scope: repository inspection and local-only checks. No production requests, production data changes, deployment, dependency installation, or commit was performed.

## 1. Architecture and route inventory

The backend uses Next.js App Router route handlers, Clerk identity, Prisma/PostgreSQL persistence, ioredis for cache/progress/rate limits, Groq for generated content, and AWS S3 presigned uploads. The current route inventory contains 14 handlers:

| Route | Method | Auth/ownership | Cost/risk and current control |
|---|---|---|---|
| `/api/cover-letter` | POST | Now requires Clerk sign-in | Groq; user quota and bounded JSON |
| `/api/dashboard` | GET | Database user required; now returns 401 when absent | Bounded Prisma reads; per-user read quota |
| `/api/debug/redis` | GET | Now development-only; 404 otherwise | Enumerates matching Redis keys in development |
| `/api/interview/cleanup` | DELETE | Database user required | User-scoped delete; per-user write quota |
| `/api/interview/evaluate` | POST | Database user required; the existing uncommitted change checks session ownership and returns 404 for another user's/missing session | Groq; quota and bounded JSON |
| `/api/interview/generate` | POST | Database user required | Groq for non-DSA; DSA creates a session; quota and bounded JSON |
| `/api/interview/history` | GET | Database user required | Up to 30 sessions, but nested answers are currently unbounded per session |
| `/api/interview/run-code` | POST | Now requires Clerk sign-in | Compiles/runs submitted Java; per-user quota and size/time limits, but no sandbox isolation |
| `/api/mentor` | POST | Now requires Clerk sign-in | Groq; per-user quota and bounded prompt |
| `/api/redis-test` | GET | Now development-only; 404 otherwise | Writes a test key in development |
| `/api/resume/analyze` | POST | Database user required | Groq; per-user quota and bounded resume/job-description input |
| `/api/resume/history` | GET | Database user required | Up to 30 records; per-user read quota |
| `/api/roadmap` | POST | Now requires Clerk sign-in | Groq; per-user quota and bounded JSON |
| `/api/upload/presigned-url` | POST | Clerk user required | Per-user quota, MIME/size checks and short-lived presigned URL |

The application proxy protects UI paths, but API authorization is enforced in individual route handlers. Explicit handler checks are important because the UI route matcher alone is not a reliable API authorization boundary.

## 2. Initial audit findings

- `src/lib/rate-limit.ts` existed and was used by interview generation/evaluation, resume analysis, and mentor. It used separate `INCR`, `EXPIRE`, and `TTL` calls, creating a race where concurrent calls could leave a key without expiry. Its Redis failure fallback returned `success: true`, so costly operations failed open.
- Cover-letter and roadmap handlers called Groq without handler-level authentication or rate limiting. Mentor permitted unauthenticated traffic and keyed it by request IP headers.
- The interview evaluation route's existing uncommitted changes now check `sessionId` plus the authenticated database `userId` before use. This ownership fix was already present in the worktree before this implementation; it was preserved and integrated with the new fail-closed limit behavior.
- The Java runner invokes `javac` and `java` on the application host. It had timeouts and output caps, but no process/container isolation or memory/CPU quotas. A timeout is not a sandbox.
- S3 presigned URL issuance checked MIME type but not file size or request volume. MIME is client-supplied and is not content inspection.
- `/api/debug/redis` returned Redis keys and `/api/redis-test` wrote a key without production protection.
- The Prisma client logged all SQL queries in every environment. Query parameters can contain resume text, answers, and personal data.
- The dashboard route in `HEAD` made one redundant `resumeAnalysis.findFirst` in addition to `findMany` returning the latest 10 analyses. The existing staged optimization removes that duplicate operation. The dashboard's 20 interview rows, 100 answer rows, and 10 resume rows are bounded. The history route limits sessions but not the number of answers attached to each session.
- `getCurrentDbUser()` calls Clerk `currentUser()` and performs a Prisma upsert on each authenticated request. This is a repeated DB write/read path to review with measurements before changing its semantics.
- Interview evaluation persists answer, used-question, and session completion data in separate operations, launched asynchronously after returning its response. Failures are logged and swallowed; partial persistence/races remain possible.
- No evidence from the inspected code justified adding a speculative database index. No schema changes were made.

## 3. Changes made

| File | Change |
|---|---|
| `src/lib/rate-limit.ts` | Replaced the multi-command counter with one atomic Redis Lua fixed-window operation; hashes identities in Redis keys; adds explicit `allowed` / `limited` / `unavailable` states, 429 `Retry-After`, 503 fail-closed responses, and validated environment quota overrides. |
| `src/lib/rate-limit-core.mjs` | Added testable fixed-window script, key hashing, result calculation, outage result, and positive integer quota parsing. |
| `src/lib/redis.ts` | Made `safeRedis` timeout configurable and clears its timer after completion. The limiter uses a 1.5-second timeout. |
| `src/lib/request-body.mjs` | Added incremental JSON reading with an enforced byte cap, including chunked bodies without `Content-Length`. |
| `src/lib/prisma.ts` | Restricts SQL query logging to development; production keeps errors and warnings only. |
| `src/app/api/interview/generate/route.ts`, `src/app/api/interview/evaluate/route.ts`, `src/app/api/resume/analyze/route.ts`, `src/app/api/mentor/route.ts` | Added fail-closed Redis outage handling. Existing per-user AI quotas are configurable. Added bounded request reading for the AI payloads. |
| `src/app/api/cover-letter/route.ts`, `src/app/api/roadmap/route.ts` | Added Clerk authentication, per-user Groq quotas, bounded JSON bodies, and field-length caps while preserving route-specific response fields on errors. |
| `src/app/api/interview/run-code/route.ts` | Added Clerk authentication, per-user compute quota, 64 KiB JSON cap, and 24,000-character caps per submitted source field. Existing process timeouts remain; this does not provide sandbox isolation. |
| `src/app/api/upload/presigned-url/route.ts`, `src/lib/upload-to-s3.ts` | Added a per-user presign quota, 4 KiB JSON cap, file-size validation capped at 5 MiB, signed content length, and filename length cap; browser now sends file size. |
| `src/app/api/dashboard/route.ts`, `src/app/api/interview/history/route.ts`, `src/app/api/resume/history/route.ts`, `src/app/api/interview/cleanup/route.ts` | Added per-user database/read/write quotas. Dashboard now returns 401 for no database user. |
| `src/app/api/debug/redis/route.ts`, `src/app/api/redis-test/route.ts` | Return 404 outside development. |
| `tests/rate-limit-core.test.mjs`, `tests/request-body.test.mjs` | Added pure unit coverage for limiter policy/key logic and bounded JSON parsing. |

Default per-user limits are in route code and may be overridden with positive integer environment variables. Invalid overrides fail before the route performs its expensive operation.

| Environment override | Default | Window |
|---|---:|---|
| `RATE_LIMIT_INTERVIEW_GENERATE_PER_MINUTE` | 10 | 1 minute |
| `RATE_LIMIT_INTERVIEW_EVALUATE_PER_MINUTE` | 10 | 1 minute |
| `RATE_LIMIT_RESUME_ANALYZE_PER_5_MINUTES` | 5 | 5 minutes |
| `RATE_LIMIT_MENTOR_PER_MINUTE` | 10 | 1 minute |
| `RATE_LIMIT_COVER_LETTER_PER_5_MINUTES` | 5 | 5 minutes |
| `RATE_LIMIT_ROADMAP_PER_5_MINUTES` | 5 | 5 minutes |
| `RATE_LIMIT_RUN_CODE_PER_MINUTE` | 5 | 1 minute |
| `RATE_LIMIT_PRESIGNED_URLS_PER_10_MINUTES` | 10 | 10 minutes |
| `RATE_LIMIT_DASHBOARD_PER_MINUTE` | 60 | 1 minute |
| `RATE_LIMIT_INTERVIEW_HISTORY_PER_MINUTE` | 60 | 1 minute |
| `RATE_LIMIT_RESUME_HISTORY_PER_MINUTE` | 60 | 1 minute |
| `RATE_LIMIT_INTERVIEW_CLEANUP_PER_MINUTE` | 10 | 1 minute |

These are conservative starting defaults, not provider quota claims. Tune them using legitimate traffic, rejection rates, and provider spend. The fixed-window algorithm can permit a burst across adjacent window boundaries; a token bucket can be considered if measured traffic requires smoother shaping.

## 4. Tests and validation

Executed directly with Node (individual test files, avoiding the test runner's child-process mode):

| Test file | Passed | Failed |
|---|---:|---:|
| `tests/dashboard-metrics.test.mjs` | 2 | 0 |
| `tests/rate-limit-core.test.mjs` | 6 | 0 |
| `tests/request-body.test.mjs` | 4 | 0 |
| **Total** | **12** | **0** |

The limiter tests cover the Lua script shape, identity key hashing, quota boundary calculation, invalid values, configuration parsing, and the fail-closed outage result. The body tests cover valid JSON, oversized declared and streamed payloads, and malformed JSON. They do **not** execute Lua against a real Redis server or exercise authenticated HTTP routes.

Validation blockers:

- `node --test tests/*.test.mjs` failed with `spawn EPERM` because Node's multi-file test runner could not spawn its test workers. Running each file directly succeeded.
- `npx tsc --noEmit` could not type-check: existing `node_modules/typescript/lib` is missing standard library files including `lib.es5.d.ts`, `lib.dom.d.ts`, and `lib.esnext.d.ts`.
- ESLint could not start: `node_modules/eslint/package.json` is missing. No package installation was attempted.
- Prisma validation could not start: `node_modules/prisma/build/prisma_schema_build_bg.wasm` is missing. Validation used a dummy localhost `DATABASE_URL` and did not connect to a database.
- Docker is unavailable: the Docker Desktop engine pipe is absent. No listener was found on ports 3000â€“3003, 5433, or 6379. No benchmark, Redis integration test, or authenticated route test was run.

## 5. Performance and engineering metrics

The saved original dashboard summary is a 30-request, one-VU run without a warm-up phase. The first request included Next.js dev compilation and reached 3,584.478 ms. Previously reported optimized numbers are not accompanied by an equivalent raw summary in the repository. These runs are not comparable; no percentage improvement is claimed.

| Metric | Original saved run | Optimized prior report | Verified comparison |
|---|---:|---:|---|
| Dashboard average | 252.83 ms | 146.63 ms (reported earlier) | NOT MEASURED comparably |
| P50 | 124.08 ms | 131.89 ms (reported earlier) | NOT MEASURED comparably |
| P90 | 203.68 ms | 225.41 ms (reported earlier) | NOT MEASURED comparably |
| P95 | 362.05 ms | 253.46 ms (reported earlier) | NOT MEASURED comparably |
| Maximum | 3,584.48 ms | Not recorded here | NOT MEASURED comparably |
| Failure rate | 0% in saved k6 output | 0% previously reported | NOT MEASURED comparably |
| Throughput | 0.789 requests/second in saved k6 output | Not recorded here | NOT MEASURED comparably |
| Prisma client operations per dashboard request | 5 in `HEAD` by source inspection (user upsert plus four reads) | 4 in staged optimized route (user upsert plus three reads) | Source-derived reduction of 1 call; SQL query count NOT MEASURED |
| Database query duration/count | Not recorded | Not recorded | NOT MEASURED |
| Rate-limit 429 / Redis outage enforcement | No route-level integration baseline | Unit policy tests only | HTTP enforcement NOT MEASURED |
| Authorization HTTP tests | None found | Not run | NOT MEASURED |

The one-call dashboard reduction is visible in the staged diff but has no measured SQL-query or latency result. It must not be described as a measured performance gain.

## 6. Repeatable local verification

First start Docker Desktop, then from the project root:

```powershell
docker compose up -d postgres redis
docker compose ps
```

For development, explicitly override the cloud database URL in the **server process** so requests can only reach local PostgreSQL and Redis. Keep Clerk keys in local development configuration and do not print them:

```powershell
$env:DATABASE_URL = 'postgresql://placementprep_user:placementprep_pass@127.0.0.1:5433/placementprep_ai?schema=public'
$env:REDIS_URL = 'redis://127.0.0.1:6379'
npm run dev -- --port 3000
```

If port 3000 is occupied, inspect the owning process and choose a free local port; do not start a duplicate server on the occupied port. Before any API test, confirm `docker compose ps` shows only the local project services. Do not use the `.env.local` cloud `DATABASE_URL` for these checks.

### Authentication and ownership

Use two local Clerk development test users. Keep each browser cookie in a PowerShell environment variable and never echo it:

```powershell
$headersA = @{ Cookie = $env:PLACEMENTPREP_TEST_COOKIE_A }
$headersB = @{ Cookie = $env:PLACEMENTPREP_TEST_COOKIE_B }
```

1. With no cookie, call `GET http://localhost:3000/api/dashboard` and `POST /api/interview/generate`; expect 401.
2. With user A, create a DSA/Array/Easy interview and retain its returned `sessionId` locally.
3. Submit that session ID to `/api/interview/evaluate` with user B. Expect 404; verify the session remains unchanged and no answer was added.
4. Submit the same valid session as user A. Expect the normal evaluation response (or a configured service error); no B-owned access should occur.

For a rate-limit test, restart the local app with `RATE_LIMIT_INTERVIEW_GENERATE_PER_MINUTE=2`, use a fresh test identity, and send three valid DSA generation requests. The expected statuses are 200, 200, then 429; the final response must include `Retry-After` and `X-RateLimit-Limit: 2`. DSA avoids Groq calls, but it creates local interview-session rows. Run this only against the disposable/local database.

For Redis outage behavior, stop and restart only the local Redis service while the local app remains running:

```powershell
docker compose stop redis
# Send one valid authenticated request to /api/interview/generate.
# Expected: 503 with Retry-After; no session/Groq work should proceed past the limiter.
docker compose start redis
```

Measure Redis rate-limit decisions separately: allowed count, 429 count, 503 count while Redis is stopped, and `Retry-After`. Real concurrent enforcement requires a Redis-backed integration test; the current unit suite does not prove server concurrency behavior.

### Local dashboard benchmark

The existing `benchmarks/dashboard.js` targets port 3001, uses one VU and 30 iterations, and has no warm-up. To produce a valid comparison, use the same test user, local DB/Redis, code dependencies, request, and k6 version for original and optimized copies. Start each implementation on a different free port. For each version, issue 3 authenticated warm-up GETs that are excluded from metrics, then run 30 measured requests. Repeat the warm-up plus measured run three times per version. Save each summary separately and compare average, P50, P90, P95, standard deviation, failure rate, and throughput. Do not reuse the saved cold-start baseline as a warm result. Do not send any benchmark request to Neon/Vercel/production.

## 7. Remaining risks and follow-up work

- **Critical:** Java code still runs as a child process on the application host with host filesystem/network access and no OS/container sandbox or memory limit. Do not expose this route publicly until it runs in an isolated execution service/container with CPU, memory, process-count, filesystem, and network restrictions. Authentication and rate limits reduce abuse but do not make execution safe.
- Resume upload checks declared MIME and signed size, not file signatures/content. Consider malware scanning/content validation and an S3 lifecycle/quota strategy.
- Interview history can return arbitrarily many answers across 30 sessions; add cursor pagination or an explicit product-approved answer cap and measure payload size.
- Per-user rate limits do not impose a global Groq spend ceiling or cap concurrent calls across many accounts. Add a provider-wide budget/concurrency circuit breaker after observing traffic.
- Interview evaluation's asynchronous persistence can fail after returning success and uses multiple non-transactional operations. Consider awaiting a transaction and adding route integration tests.
- The fixed-window limiter's Redis atomic behavior, Redis outage path, Clerk authorization, 401/404/429 contracts, S3 signed-size behavior, and local benchmark all need integration verification after dependencies and local services are restored.
- No indexes were added because no local query plan was available; use `EXPLAIN (ANALYZE, BUFFERS)` on a non-production dataset before any index migration.

## 8. Honest resume-ready statements

- Implemented atomic Redis fixed-window rate limiting with per-user identities, hashed Redis keys, configurable quotas, 429/Retry-After responses, and fail-closed behavior on Redis errors across AI, compute, upload, and database-heavy API routes.
- Added bounded request-body parsing and route-level payload limits for AI prompts, Java submissions, and upload URL requests.
- Added 10 passing Node unit tests for rate-limit policy logic and bounded JSON parsing; no Redis-backed concurrency or authenticated-route test has been verified yet.
- Reduced dashboard Prisma client operations by one in the existing staged optimization, based on source inspection; latency and SQL-query-count improvement remain unmeasured.

