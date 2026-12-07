CREATE TABLE "guest_trials" (
    "id" TEXT NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "used" INTEGER NOT NULL DEFAULT 0 CHECK ("used" >= 0),
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "guest_trials_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "guest_trials_tokenHash_key" ON "guest_trials"("tokenHash");
CREATE INDEX "guest_trials_expiresAt_idx" ON "guest_trials"("expiresAt");

CREATE TABLE "guest_trial_requests" (
    "id" TEXT NOT NULL,
    "trialId" TEXT NOT NULL,
    "requestId" VARCHAR(96) NOT NULL,
    "requestHash" CHAR(64) NOT NULL,
    "reply" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "guest_trial_requests_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "guest_trial_requests_trialId_requestId_key" ON "guest_trial_requests"("trialId", "requestId");
CREATE INDEX "guest_trial_requests_trialId_createdAt_idx" ON "guest_trial_requests"("trialId", "createdAt");
ALTER TABLE "guest_trial_requests" ADD CONSTRAINT "guest_trial_requests_trialId_fkey"
  FOREIGN KEY ("trialId") REFERENCES "guest_trials"("id") ON DELETE CASCADE ON UPDATE CASCADE;
