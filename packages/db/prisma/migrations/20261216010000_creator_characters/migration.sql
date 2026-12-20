-- Creator Studio: 사용자가 만든 캐릭터 서버 저장 + 저장 이력

-- CreateTable
CREATE TABLE "creator_characters" (
    "id" VARCHAR(64) NOT NULL,
    "userId" TEXT,
    "guestTrialId" TEXT,
    "data" JSONB NOT NULL,
    "name" VARCHAR(30) NOT NULL,
    "status" VARCHAR(16) NOT NULL DEFAULT 'PRIVATE',
    "visibility" VARCHAR(16) NOT NULL DEFAULT 'PRIVATE',
    "rating" VARCHAR(16) NOT NULL DEFAULT 'GENERAL',
    "allowRemix" BOOLEAN NOT NULL DEFAULT false,
    "allowVideo" BOOLEAN NOT NULL DEFAULT false,
    "showPrompt" BOOLEAN NOT NULL DEFAULT false,
    "reviewNote" VARCHAR(300),
    "reviewedAt" TIMESTAMPTZ(3),
    "reviewedBy" VARCHAR(64),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "creator_characters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_character_versions" (
    "id" TEXT NOT NULL,
    "characterId" VARCHAR(64) NOT NULL,
    "version" INTEGER NOT NULL,
    "data" JSONB NOT NULL,
    "note" VARCHAR(80),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "creator_character_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "creator_characters_userId_updatedAt_idx" ON "creator_characters"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "creator_characters_guestTrialId_updatedAt_idx" ON "creator_characters"("guestTrialId", "updatedAt");

-- CreateIndex
CREATE INDEX "creator_characters_status_updatedAt_idx" ON "creator_characters"("status", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "creator_character_versions_characterId_version_key" ON "creator_character_versions"("characterId", "version");

-- AddForeignKey
ALTER TABLE "creator_characters" ADD CONSTRAINT "creator_characters_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_characters" ADD CONSTRAINT "creator_characters_guestTrialId_fkey" FOREIGN KEY ("guestTrialId") REFERENCES "guest_trials"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_character_versions" ADD CONSTRAINT "creator_character_versions_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "creator_characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
