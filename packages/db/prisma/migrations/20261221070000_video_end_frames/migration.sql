-- 이어지는 영상: 끝 2초 스크린샷 후보와, 고른 장면의 끝 상태 글

-- AlterTable
ALTER TABLE "video_jobs" ADD COLUMN "frameUrls" JSONB,
ADD COLUMN "endState" VARCHAR(800);
