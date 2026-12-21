-- 사용 기록 장부: 누가 누구의 창작물을 썼는지 (금액 없음, 추가만)

-- CreateTable
CREATE TABLE "asset_uses" (
    "id" TEXT NOT NULL,
    "kind" VARCHAR(24) NOT NULL,
    "actorKey" VARCHAR(80) NOT NULL,
    "assetType" VARCHAR(16) NOT NULL,
    "assetId" VARCHAR(64) NOT NULL,
    "ownerKey" VARCHAR(80) NOT NULL,
    "role" VARCHAR(8) NOT NULL DEFAULT 'DIRECT',
    "viaId" VARCHAR(64),
    "refId" VARCHAR(64),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_uses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "asset_uses_kind_refId_assetType_assetId_key" ON "asset_uses"("kind", "refId", "assetType", "assetId");

-- CreateIndex
CREATE INDEX "asset_uses_ownerKey_createdAt_idx" ON "asset_uses"("ownerKey", "createdAt");

-- CreateIndex
CREATE INDEX "asset_uses_assetType_assetId_createdAt_idx" ON "asset_uses"("assetType", "assetId", "createdAt");

-- CreateIndex
CREATE INDEX "asset_uses_actorKey_createdAt_idx" ON "asset_uses"("actorKey", "createdAt");
