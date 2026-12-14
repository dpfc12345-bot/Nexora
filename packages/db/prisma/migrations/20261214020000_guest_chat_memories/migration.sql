-- 장기 기억: 게스트 체험 세션도 기억을 가질 수 있다 (세션이 끝나면 함께 지워진다)
-- AlterTable
ALTER TABLE "chat_memories" ADD COLUMN     "guestTrialId" TEXT,
ALTER COLUMN "userId" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "chat_memories_guestTrialId_characterId_idx" ON "chat_memories"("guestTrialId", "characterId");

-- AddForeignKey
ALTER TABLE "chat_memories" ADD CONSTRAINT "chat_memories_guestTrialId_fkey" FOREIGN KEY ("guestTrialId") REFERENCES "guest_trials"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 주인은 정확히 하나
ALTER TABLE "chat_memories" ADD CONSTRAINT "chat_memories_owner_check" CHECK (("userId" IS NULL) <> ("guestTrialId" IS NULL));
