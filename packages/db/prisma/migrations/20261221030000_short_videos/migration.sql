-- 숏츠: 공개 게재한 영상과 신고

-- CreateTable
CREATE TABLE "short_videos" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "characterId" VARCHAR(64) NOT NULL,
    "characterName" VARCHAR(60) NOT NULL,
    "originOwnerKey" VARCHAR(80),
    "title" VARCHAR(60) NOT NULL,
    "caption" VARCHAR(200),
    "url" VARCHAR(1000) NOT NULL,
    "aspectRatio" VARCHAR(8) NOT NULL,
    "durationSec" SMALLINT NOT NULL,
    "status" VARCHAR(16) NOT NULL DEFAULT 'PENDING',
    "reviewNote" VARCHAR(300),
    "reviewedAt" TIMESTAMPTZ(3),
    "reviewedBy" VARCHAR(64),
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "short_videos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "short_reports" (
    "id" TEXT NOT NULL,
    "shortId" TEXT NOT NULL,
    "reporterKey" VARCHAR(80) NOT NULL,
    "reason" VARCHAR(32) NOT NULL,
    "details" VARCHAR(500),
    "status" VARCHAR(16) NOT NULL DEFAULT 'OPEN',
    "note" VARCHAR(300),
    "resolvedBy" VARCHAR(64),
    "resolvedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "short_reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "short_videos_jobId_key" ON "short_videos"("jobId");

-- CreateIndex
CREATE INDEX "short_videos_status_reviewedAt_idx" ON "short_videos"("status", "reviewedAt");

-- CreateIndex
CREATE INDEX "short_videos_userId_createdAt_idx" ON "short_videos"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "short_reports_shortId_reporterKey_key" ON "short_reports"("shortId", "reporterKey");

-- CreateIndex
CREATE INDEX "short_reports_status_createdAt_idx" ON "short_reports"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "short_videos" ADD CONSTRAINT "short_videos_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "short_reports" ADD CONSTRAINT "short_reports_shortId_fkey" FOREIGN KEY ("shortId") REFERENCES "short_videos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
