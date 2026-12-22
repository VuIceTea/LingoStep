CREATE TABLE "notification_preferences" (
 "user_id" UUID NOT NULL, "flashcard_reminders" BOOLEAN NOT NULL DEFAULT true,
 "time_zone" TEXT NOT NULL DEFAULT 'UTC', "reminder_time" TEXT NOT NULL DEFAULT '09:00',
 "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("user_id")
);
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
