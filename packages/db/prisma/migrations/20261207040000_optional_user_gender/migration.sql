CREATE TYPE "UserGender" AS ENUM ('MALE', 'FEMALE');
ALTER TABLE "users" ADD COLUMN "gender" "UserGender";
