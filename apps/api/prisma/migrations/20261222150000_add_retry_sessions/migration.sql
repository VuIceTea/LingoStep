CREATE TABLE "retry_sessions" (
 "id" UUID NOT NULL,
 "source_attempt_id" UUID NOT NULL,
 "client_request_id" UUID NOT NULL,
 "question_ids" UUID[] NOT NULL,
 "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "retry_sessions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "retry_sessions_source_attempt_id_client_request_id_key" ON "retry_sessions"("source_attempt_id", "client_request_id");
ALTER TABLE "retry_sessions" ADD CONSTRAINT "retry_sessions_source_attempt_id_fkey" FOREIGN KEY ("source_attempt_id") REFERENCES "attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
