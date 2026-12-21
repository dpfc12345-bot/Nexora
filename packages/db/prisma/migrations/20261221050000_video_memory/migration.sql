-- 영상 기억: 영상마다 정리된 장면·사용자가 본 글·마지막 장면 그림, 그리고 지금 장면 상태

-- AlterTable
ALTER TABLE "video_jobs" ADD COLUMN "scene" JSONB,
ADD COLUMN "sceneText" TEXT,
ADD COLUMN "lastFrameUrl" VARCHAR(300);

-- CreateIndex
CREATE INDEX "video_jobs_userId_characterId_createdAt_idx" ON "video_jobs"("userId", "characterId", "createdAt");

-- CreateIndex
CREATE INDEX "video_jobs_guestTrialId_characterId_createdAt_idx" ON "video_jobs"("guestTrialId", "characterId", "createdAt");

-- CreateTable
CREATE TABLE "story_states" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "guestTrialId" TEXT,
    "characterId" VARCHAR(64) NOT NULL,
    "data" JSONB NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "story_states_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "story_states_userId_characterId_idx" ON "story_states"("userId", "characterId");

-- CreateIndex
CREATE INDEX "story_states_guestTrialId_characterId_idx" ON "story_states"("guestTrialId", "characterId");

-- AddForeignKey
ALTER TABLE "story_states" ADD CONSTRAINT "story_states_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "story_states" ADD CONSTRAINT "story_states_guestTrialId_fkey" FOREIGN KEY ("guestTrialId") REFERENCES "guest_trials"("id") ON DELETE CASCADE ON UPDATE CASCADE;
