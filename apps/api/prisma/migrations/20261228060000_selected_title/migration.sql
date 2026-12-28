ALTER TABLE "users" ADD COLUMN "selected_title_tier" SMALLINT
  CHECK ("selected_title_tier" BETWEEN 1 AND 6);
