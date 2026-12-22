ALTER TABLE "retry_sessions" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'in_progress',
 ADD COLUMN "submitted_at" TIMESTAMPTZ(3), ADD COLUMN "result" JSONB;
CREATE TABLE "retry_answers" (
 "retry_session_id" UUID NOT NULL, "question_id" UUID NOT NULL, "answer" JSONB NOT NULL,
 "is_correct" BOOLEAN, "awarded_points" DECIMAL(8,2),
 "saved_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "retry_answers_pkey" PRIMARY KEY ("retry_session_id", "question_id")
);
ALTER TABLE "retry_answers" ADD CONSTRAINT "retry_answers_retry_session_id_fkey" FOREIGN KEY ("retry_session_id") REFERENCES "retry_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "retry_answers" ADD CONSTRAINT "retry_answers_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
