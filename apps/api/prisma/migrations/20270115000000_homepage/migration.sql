CREATE TABLE "Homepage" (
 "id" INTEGER PRIMARY KEY,
 "revision" INTEGER NOT NULL DEFAULT 0,
 "draft" JSONB,
 "published" JSONB
);
INSERT INTO "Homepage" ("id") VALUES (1);
