ALTER TABLE "users" ADD COLUMN "goal_minutes" INTEGER NOT NULL DEFAULT 30 CHECK ("goal_minutes" IN (15,30,45,60));
CREATE TABLE "study_days" (
 "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "day" DATE NOT NULL,
 "minutes" INTEGER NOT NULL DEFAULT 0,
 "last_tick" TIMESTAMPTZ(3) NOT NULL,
 PRIMARY KEY ("user_id","day")
);
