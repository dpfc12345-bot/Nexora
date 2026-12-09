-- 구글 로그인: 비밀번호 없는 계정 허용 + 구글 계정 ID 연결
ALTER TABLE "users" ALTER COLUMN "passwordHash" DROP NOT NULL;
ALTER TABLE "users" ADD COLUMN "googleSub" VARCHAR(255);
CREATE UNIQUE INDEX "users_googleSub_key" ON "users"("googleSub");
