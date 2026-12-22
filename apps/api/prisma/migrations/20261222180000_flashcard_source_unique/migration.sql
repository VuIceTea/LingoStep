CREATE UNIQUE INDEX "flashcards_user_id_source_question_id_key" ON "flashcards"("user_id", "source_question_id");
CREATE INDEX "flashcards_user_id_due_at_idx" ON "flashcards"("user_id", "due_at");
