CREATE TABLE "retry_reviews" (
 "id" UUID NOT NULL,
 "retry_session_id" UUID NOT NULL,
 "question_id" UUID NOT NULL,
 "reviewer_id" UUID NOT NULL,
 "awarded_points" DECIMAL(8,2) NOT NULL,
 "feedback" TEXT NOT NULL,
 "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "retry_reviews_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "retry_reviews_retry_session_id_question_id_key" ON "retry_reviews"("retry_session_id", "question_id");
ALTER TABLE "retry_reviews" ADD CONSTRAINT "retry_reviews_retry_session_id_question_id_fkey" FOREIGN KEY ("retry_session_id", "question_id") REFERENCES "retry_answers"("retry_session_id", "question_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "retry_reviews" ADD CONSTRAINT "retry_reviews_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
