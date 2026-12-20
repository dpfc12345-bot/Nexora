-- Additive, portable PostgreSQL migration. No existing user/chat tables are rewritten.
CREATE TYPE "PeopleAgeBand" AS ENUM ('TEEN_13_15', 'TEEN_16_17', 'ADULT');
CREATE TYPE "PeoplePurpose" AS ENUM ('FRIENDSHIP', 'DATING', 'BOTH');
CREATE TYPE "PeopleConnectionStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'CLOSED');

CREATE TABLE "people_age_assurance" (
  "userId" TEXT NOT NULL PRIMARY KEY,
  "band" "PeopleAgeBand" NOT NULL,
  "verifiedUntil" TIMESTAMPTZ(3) NOT NULL,
  "reference" VARCHAR(160) NOT NULL,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL
);
CREATE TABLE "people_profiles" (
  "userId" TEXT NOT NULL PRIMARY KEY,
  "displayName" VARCHAR(40) NOT NULL,
  "bio" VARCHAR(300) NOT NULL,
  "language" VARCHAR(2) NOT NULL,
  "availability" VARCHAR(16) NOT NULL,
  "purpose" "PeoplePurpose" NOT NULL DEFAULT 'FRIENDSHIP',
  "topics" TEXT[],
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "analysisConsent" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL
);
CREATE TABLE "people_connections" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "pairKey" TEXT NOT NULL,
  "fromId" TEXT NOT NULL,
  "toId" TEXT NOT NULL,
  "intent" "PeoplePurpose" NOT NULL,
  "status" "PeopleConnectionStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL
);
CREATE TABLE "people_messages" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "sequence" SERIAL NOT NULL,
  "connectionId" TEXT NOT NULL,
  "senderId" TEXT NOT NULL,
  "clientId" VARCHAR(96) NOT NULL,
  "text" VARCHAR(2000) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "people_blocks" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "ownerId" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "people_reports" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "reporterId" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "reason" VARCHAR(32) NOT NULL,
  "details" VARCHAR(500) NOT NULL,
  "messageId" TEXT,
  "evidence" VARCHAR(2000),
  "status" VARCHAR(16) NOT NULL DEFAULT 'OPEN',
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "people_profiles_enabled_language_idx" ON "people_profiles"("enabled", "language");
CREATE UNIQUE INDEX "people_connections_pairKey_key" ON "people_connections"("pairKey");
CREATE INDEX "people_connections_fromId_status_idx" ON "people_connections"("fromId", "status");
CREATE INDEX "people_connections_toId_status_idx" ON "people_connections"("toId", "status");
CREATE UNIQUE INDEX "people_messages_sequence_key" ON "people_messages"("sequence");
CREATE INDEX "people_messages_connectionId_sequence_idx" ON "people_messages"("connectionId", "sequence");
CREATE UNIQUE INDEX "people_messages_senderId_clientId_key" ON "people_messages"("senderId", "clientId");
CREATE UNIQUE INDEX "people_blocks_ownerId_targetId_key" ON "people_blocks"("ownerId", "targetId");
CREATE INDEX "people_reports_status_createdAt_idx" ON "people_reports"("status", "createdAt");
ALTER TABLE "people_age_assurance" ADD CONSTRAINT "people_age_assurance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "people_profiles" ADD CONSTRAINT "people_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "people_messages" ADD CONSTRAINT "people_messages_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "people_connections"("id") ON DELETE CASCADE ON UPDATE CASCADE;
