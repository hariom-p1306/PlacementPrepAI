-- Enable pgvector (available on Neon Postgres free tier: vector 0.8.7)
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE "DocumentChunk" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "chunkIndex" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "metadata" JSONB,
    "embedding" vector(768),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentChunk_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DocumentChunk_userId_sourceType_sourceId_idx"
    ON "DocumentChunk"("userId", "sourceType", "sourceId");

CREATE INDEX "DocumentChunk_userId_sourceType_idx"
    ON "DocumentChunk"("userId", "sourceType");

-- HNSW cosine index for fast approximate nearest-neighbour vector search
CREATE INDEX "DocumentChunk_embedding_hnsw_idx"
    ON "DocumentChunk" USING hnsw ("embedding" vector_cosine_ops);

CREATE TABLE "JdMatchReport" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "targetRole" TEXT NOT NULL,
    "matchScore" DOUBLE PRECISION NOT NULL,
    "atsScore" DOUBLE PRECISION NOT NULL,
    "skillsMatch" DOUBLE PRECISION NOT NULL,
    "keywordMatch" DOUBLE PRECISION NOT NULL,
    "matchedKeywords" TEXT[],
    "missingKeywords" TEXT[],
    "strengths" TEXT[],
    "gaps" TEXT[],
    "suggestedBullets" TEXT[],
    "interviewQuestions" TEXT[],
    "summary" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "retrievalMethod" TEXT,
    "embeddingProvider" TEXT,
    "resumeSourceId" TEXT,
    "jdSourceId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JdMatchReport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "JdMatchReport_userId_createdAt_idx"
    ON "JdMatchReport"("userId", "createdAt" DESC);

ALTER TABLE "DocumentChunk"
    ADD CONSTRAINT "DocumentChunk_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "JdMatchReport"
    ADD CONSTRAINT "JdMatchReport_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
