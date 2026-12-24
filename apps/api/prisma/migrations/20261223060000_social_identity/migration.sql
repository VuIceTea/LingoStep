CREATE TABLE "social_identities" (
  "provider" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  PRIMARY KEY ("provider", "subject"),
  UNIQUE ("user_id", "provider")
);
