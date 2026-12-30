CREATE TABLE "bank_presets" (
 "id" UUID PRIMARY KEY,
 "author_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "name" TEXT NOT NULL,
 "config" JSONB NOT NULL
);
CREATE UNIQUE INDEX "bank_presets_author_id_name_key" ON "bank_presets"("author_id","name");
