-- Optional content mode, independent of user gender and existing preferences.
CREATE TYPE "AudienceMode" AS ENUM ('FOR_HIM', 'FOR_HER');
ALTER TABLE "users" ADD COLUMN "audienceMode" "AudienceMode";
