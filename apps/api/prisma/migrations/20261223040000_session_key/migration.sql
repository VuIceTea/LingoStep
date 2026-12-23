ALTER TABLE "sessions" ADD COLUMN "session_key" UUID;
CREATE UNIQUE INDEX "sessions_session_key_key" ON "sessions"("session_key");
