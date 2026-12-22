CREATE TABLE "notifications" (
 "id" UUID NOT NULL, "user_id" UUID NOT NULL, "type" TEXT NOT NULL, "day_key" TEXT NOT NULL,
 "title" TEXT NOT NULL, "body" TEXT NOT NULL, "data" JSONB NOT NULL, "read_at" TIMESTAMPTZ(3),
 "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "notifications_user_id_type_day_key_key" ON "notifications"("user_id","type","day_key");
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id","created_at");
CREATE INDEX "notifications_user_id_read_at_idx" ON "notifications"("user_id","read_at");
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
