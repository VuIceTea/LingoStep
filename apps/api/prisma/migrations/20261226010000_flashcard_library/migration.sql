ALTER TABLE "flashcards" ADD COLUMN "phonetic" TEXT, ADD COLUMN "part_of_speech" TEXT, ADD COLUMN "example" TEXT;
ALTER TABLE "flashcard_decks" ADD COLUMN "category" TEXT NOT NULL DEFAULT 'Của tôi', ADD COLUMN "topic" TEXT NOT NULL DEFAULT 'Khác', ADD COLUMN "saved" BOOLEAN NOT NULL DEFAULT false, ADD COLUMN "template" TEXT;
CREATE UNIQUE INDEX "flashcard_decks_user_id_template_key" ON "flashcard_decks"("user_id","template");
