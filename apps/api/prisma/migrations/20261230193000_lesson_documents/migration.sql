CREATE TABLE "lesson_documents" (
 "id" UUID PRIMARY KEY,
 "lesson_id" UUID NOT NULL REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "name" TEXT NOT NULL,
 "object_key" TEXT NOT NULL UNIQUE,
 "size" INTEGER NOT NULL,
 "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "lesson_documents_lesson_id_idx" ON "lesson_documents"("lesson_id");
