-- CreateIndex
CREATE INDEX "UsedQuestion_userId_interviewType_topic_difficulty_usedAt_idx" ON "UsedQuestion"("userId", "interviewType", "topic", "difficulty", "usedAt" DESC);
