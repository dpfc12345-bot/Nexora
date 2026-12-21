-- 숏츠 좋아요: 한 사람 한 번, 영상에는 좋아요 수를 같이 둔다

-- AlterTable
ALTER TABLE "short_videos" ADD COLUMN "likeCount" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "short_likes" (
    "shortId" TEXT NOT NULL,
    "likerKey" VARCHAR(80) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "short_likes_pkey" PRIMARY KEY ("shortId","likerKey")
);

-- CreateIndex
CREATE INDEX "short_likes_likerKey_createdAt_idx" ON "short_likes"("likerKey", "createdAt");

-- AddForeignKey
ALTER TABLE "short_likes" ADD CONSTRAINT "short_likes_shortId_fkey" FOREIGN KEY ("shortId") REFERENCES "short_videos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
