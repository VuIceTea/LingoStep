ALTER TABLE "security_policy" ADD COLUMN "lockThreshold" INTEGER NOT NULL DEFAULT 5, ADD COLUMN "lockMinutes" INTEGER NOT NULL DEFAULT 15;
CREATE TABLE "login_locks" ("user_id" UUID PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE, "attempts" TIMESTAMPTZ(3)[] NOT NULL, "until" TIMESTAMPTZ(3), "ip" TEXT);
CREATE INDEX "login_locks_until_idx" ON "login_locks"("until");
CREATE TABLE "blocked_ips" ("ip" TEXT PRIMARY KEY,"reason" TEXT NOT NULL,"actor" TEXT NOT NULL,"created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);