-- 사용자가 만든 세계관과 신고

-- CreateTable
CREATE TABLE "user_worlds" (
    "id" VARCHAR(40) NOT NULL,
    "userId" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "name" VARCHAR(30) NOT NULL,
    "status" VARCHAR(16) NOT NULL DEFAULT 'PRIVATE',
    "reviewNote" VARCHAR(300),
    "reviewedAt" TIMESTAMPTZ(3),
    "reviewedBy" VARCHAR(64),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_worlds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_world_reports" (
    "id" TEXT NOT NULL,
    "worldId" VARCHAR(40) NOT NULL,
    "reporterKey" VARCHAR(80) NOT NULL,
    "reason" VARCHAR(32) NOT NULL,
    "details" VARCHAR(500),
    "status" VARCHAR(16) NOT NULL DEFAULT 'OPEN',
    "note" VARCHAR(300),
    "resolvedBy" VARCHAR(64),
    "resolvedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_world_reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "user_worlds_userId_updatedAt_idx" ON "user_worlds"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "user_worlds_status_updatedAt_idx" ON "user_worlds"("status", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "user_world_reports_worldId_reporterKey_key" ON "user_world_reports"("worldId", "reporterKey");

-- CreateIndex
CREATE INDEX "user_world_reports_status_createdAt_idx" ON "user_world_reports"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "user_worlds" ADD CONSTRAINT "user_worlds_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_world_reports" ADD CONSTRAINT "user_world_reports_worldId_fkey" FOREIGN KEY ("worldId") REFERENCES "user_worlds"("id") ON DELETE CASCADE ON UPDATE CASCADE;
