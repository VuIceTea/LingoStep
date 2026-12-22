CREATE TABLE "flashcard_reviews" (
 "id" UUID NOT NULL, "flashcard_id" UUID NOT NULL, "client_request_id" UUID NOT NULL,
 "rating" TEXT NOT NULL, "previous_interval_days" INTEGER NOT NULL, "interval_days" INTEGER NOT NULL,
 "reviewed_at" TIMESTAMPTZ(3) NOT NULL, "due_at" TIMESTAMPTZ(3) NOT NULL,
 CONSTRAINT "flashcard_reviews_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "flashcard_reviews_flashcard_id_client_request_id_key" ON "flashcard_reviews"("flashcard_id","client_request_id");
CREATE INDEX "flashcard_reviews_flashcard_id_reviewed_at_idx" ON "flashcard_reviews"("flashcard_id","reviewed_at");
ALTER TABLE "flashcard_reviews" ADD CONSTRAINT "flashcard_reviews_flashcard_id_fkey" FOREIGN KEY ("flashcard_id") REFERENCES "flashcards"("id") ON DELETE CASCADE ON UPDATE CASCADE;
