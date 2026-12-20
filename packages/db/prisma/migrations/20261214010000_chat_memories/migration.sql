-- 장기 기억 (RAG): 로그인 유저 × 캐릭터별 기억
-- CreateTable
CREATE TABLE "chat_memories" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "characterId" VARCHAR(64) NOT NULL,
    "kind" VARCHAR(16) NOT NULL,
    "text" VARCHAR(300) NOT NULL,
    "importance" SMALLINT NOT NULL DEFAULT 3,
    "eventDate" DATE,
    "embedding" REAL[],
    "embeddingModel" VARCHAR(80),
    "lastUsedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "chat_memories_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "chat_memories_userId_characterId_idx" ON "chat_memories"("userId", "characterId");

-- AddForeignKey
ALTER TABLE "chat_memories" ADD CONSTRAINT "chat_memories_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
