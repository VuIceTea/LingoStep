ALTER TABLE "sessions" ADD COLUMN "login_ip" TEXT, ADD COLUMN "login_method" TEXT, ADD COLUMN "device_type" TEXT, ADD COLUMN "last_active_at" TIMESTAMPTZ(3);
CREATE TABLE "admin_login_failures" (
"id" UUID PRIMARY KEY, "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
"created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
"device" TEXT NOT NULL, "device_type" TEXT NOT NULL, "login_ip" TEXT, "login_method" TEXT NOT NULL);
CREATE INDEX "admin_login_failures_created_at_idx" ON "admin_login_failures" ("created_at");