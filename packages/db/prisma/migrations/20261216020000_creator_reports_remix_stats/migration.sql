-- Creator Studio: 신고 · 리믹스 원작 표시 · 성과(대화 수·대화한 사람 수·리믹스 수)

-- AlterTable
ALTER TABLE "creator_characters" ADD COLUMN "remixOf" VARCHAR(64),
ADD COLUMN "remixOfName" VARCHAR(30),
ADD COLUMN "chatCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "chatterCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "remixCount" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "creator_reports" (
    "id" TEXT NOT NULL,
    "characterId" VARCHAR(64) NOT NULL,
    "reporterKey" VARCHAR(80) NOT NULL,
    "reason" VARCHAR(32) NOT NULL,
    "details" VARCHAR(500),
    "status" VARCHAR(16) NOT NULL DEFAULT 'OPEN',
    "note" VARCHAR(300),
    "resolvedBy" VARCHAR(64),
    "resolvedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "creator_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_chatters" (
    "characterId" VARCHAR(64) NOT NULL,
    "ownerKey" VARCHAR(80) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "creator_chatters_pkey" PRIMARY KEY ("characterId","ownerKey")
);

-- CreateIndex
CREATE UNIQUE INDEX "creator_reports_characterId_reporterKey_key" ON "creator_reports"("characterId", "reporterKey");

-- CreateIndex
CREATE INDEX "creator_reports_status_createdAt_idx" ON "creator_reports"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "creator_reports" ADD CONSTRAINT "creator_reports_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "creator_characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_chatters" ADD CONSTRAINT "creator_chatters_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "creator_characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
