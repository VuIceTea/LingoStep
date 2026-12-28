ALTER TABLE "users"
  ADD COLUMN "learning_goal" TEXT,
  ADD COLUMN "english_level" TEXT,
  ADD COLUMN "share_matching" BOOLEAN NOT NULL DEFAULT false;
