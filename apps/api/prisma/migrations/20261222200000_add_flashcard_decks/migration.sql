CREATE TABLE "flashcard_decks" (
 "id" UUID NOT NULL, "user_id" UUID NOT NULL, "name" TEXT NOT NULL, "description" TEXT,
 "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "flashcard_decks_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "flashcard_decks_id_user_id_key" ON "flashcard_decks"("id","user_id");
CREATE INDEX "flashcard_decks_user_id_updated_at_idx" ON "flashcard_decks"("user_id","updated_at");
ALTER TABLE "flashcards" ADD COLUMN "deck_id" UUID;
CREATE INDEX "flashcards_deck_id_user_id_idx" ON "flashcards"("deck_id","user_id");
ALTER TABLE "flashcard_decks" ADD CONSTRAINT "flashcard_decks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "flashcards" ADD CONSTRAINT "flashcards_deck_id_user_id_fkey" FOREIGN KEY ("deck_id","user_id") REFERENCES "flashcard_decks"("id","user_id") ON DELETE RESTRICT ON UPDATE RESTRICT;
