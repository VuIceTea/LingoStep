CREATE TABLE "dictionary_words" (
 "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "word" TEXT NOT NULL,
 "saved" BOOLEAN NOT NULL DEFAULT false,
 "viewed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY ("user_id","word")
);
CREATE INDEX "dictionary_words_user_id_viewed_at_idx" ON "dictionary_words"("user_id","viewed_at");
