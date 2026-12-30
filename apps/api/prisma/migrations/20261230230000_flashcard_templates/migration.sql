-- AlterTable
ALTER TABLE "flashcard_decks" ADD COLUMN     "cover_id" UUID;

-- AlterTable
ALTER TABLE "flashcards" ADD COLUMN     "audio_id" UUID,
ADD COLUMN     "image_id" UUID;

-- CreateTable
CREATE TABLE "deck_templates" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "cover_id" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deck_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "template_words" (
    "id" UUID NOT NULL,
    "deck_id" UUID NOT NULL,
    "normalized" TEXT NOT NULL,
    "front" TEXT NOT NULL,
    "back" TEXT NOT NULL,
    "phonetic" TEXT NOT NULL,
    "part_of_speech" TEXT NOT NULL,
    "example" TEXT NOT NULL,
    "image_id" UUID,
    "audio_id" UUID,

    CONSTRAINT "template_words_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "template_words_deck_id_normalized_key" ON "template_words"("deck_id", "normalized");

-- AddForeignKey
ALTER TABLE "flashcards" ADD CONSTRAINT "flashcards_image_id_fkey" FOREIGN KEY ("image_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flashcards" ADD CONSTRAINT "flashcards_audio_id_fkey" FOREIGN KEY ("audio_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flashcard_decks" ADD CONSTRAINT "flashcard_decks_cover_id_fkey" FOREIGN KEY ("cover_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deck_templates" ADD CONSTRAINT "deck_templates_cover_id_fkey" FOREIGN KEY ("cover_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "template_words" ADD CONSTRAINT "template_words_deck_id_fkey" FOREIGN KEY ("deck_id") REFERENCES "deck_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "template_words" ADD CONSTRAINT "template_words_image_id_fkey" FOREIGN KEY ("image_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "template_words" ADD CONSTRAINT "template_words_audio_id_fkey" FOREIGN KEY ("audio_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
