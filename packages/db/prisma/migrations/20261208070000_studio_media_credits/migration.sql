-- Studio AI image/video generation, billed with credits.
CREATE TYPE "MediaKind" AS ENUM ('IMAGE', 'VIDEO');
CREATE TYPE "MediaStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED');

CREATE TABLE "credit_accounts" (
    "userId" TEXT NOT NULL,
    "balance" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "credit_accounts_pkey" PRIMARY KEY ("userId"),
    CONSTRAINT "credit_accounts_balance_check" CHECK ("balance" >= 0)
);

CREATE TABLE "credit_transactions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "reason" VARCHAR(32) NOT NULL,
    "refId" VARCHAR(64),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "credit_transactions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "media_generations" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "requestId" VARCHAR(96) NOT NULL,
    "kind" "MediaKind" NOT NULL,
    "status" "MediaStatus" NOT NULL DEFAULT 'PENDING',
    "prompt" VARCHAR(500) NOT NULL,
    "style" VARCHAR(16) NOT NULL,
    "provider" VARCHAR(32) NOT NULL,
    "cost" INTEGER NOT NULL,
    "resultUrl" VARCHAR(600),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "media_generations_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "credit_transactions_userId_createdAt_idx" ON "credit_transactions"("userId", "createdAt");
CREATE UNIQUE INDEX "media_generations_userId_requestId_key" ON "media_generations"("userId", "requestId");
CREATE INDEX "media_generations_userId_createdAt_idx" ON "media_generations"("userId", "createdAt");

ALTER TABLE "credit_accounts" ADD CONSTRAINT "credit_accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "credit_transactions" ADD CONSTRAINT "credit_transactions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "media_generations" ADD CONSTRAINT "media_generations_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
