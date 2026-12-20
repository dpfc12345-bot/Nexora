-- 영상 화질 (720p | 1080p | 1440p)
ALTER TABLE "video_jobs" ADD COLUMN "resolution" VARCHAR(8);
