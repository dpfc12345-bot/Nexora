-- 채팅 → 영상 생성 작업

-- CreateTable
CREATE TABLE "video_jobs" (
    "id" TEXT NOT NULL,
    "requestId" VARCHAR(96) NOT NULL,
    "userId" TEXT,
    "guestTrialId" TEXT,
    "characterId" VARCHAR(64) NOT NULL,
    "model" VARCHAR(32) NOT NULL,
    "provider" VARCHAR(32) NOT NULL,
    "providerModel" VARCHAR(96) NOT NULL,
    "status" VARCHAR(16) NOT NULL DEFAULT 'QUEUED',
    "prompt" TEXT NOT NULL,
    "negativePrompt" VARCHAR(600),
    "durationSec" SMALLINT NOT NULL,
    "aspectRatio" VARCHAR(8) NOT NULL,
    "imageUrl" VARCHAR(600),
    "providerJobId" VARCHAR(200),
    "resultUrl" VARCHAR(1000),
    "error" VARCHAR(300),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "video_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "video_jobs_requestId_key" ON "video_jobs"("requestId");

-- CreateIndex
CREATE INDEX "video_jobs_userId_createdAt_idx" ON "video_jobs"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "video_jobs_guestTrialId_createdAt_idx" ON "video_jobs"("guestTrialId", "createdAt");

-- AddForeignKey
ALTER TABLE "video_jobs" ADD CONSTRAINT "video_jobs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "video_jobs" ADD CONSTRAINT "video_jobs_guestTrialId_fkey" FOREIGN KEY ("guestTrialId") REFERENCES "guest_trials"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- 주인은 정확히 하나
ALTER TABLE "video_jobs" ADD CONSTRAINT "video_jobs_owner_check" CHECK (("userId" IS NULL) <> ("guestTrialId" IS NULL));
