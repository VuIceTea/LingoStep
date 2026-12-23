ALTER TABLE "credentials"
  ADD COLUMN "revoked_by_id" UUID,
  ADD COLUMN "revocation_reason" TEXT;

ALTER TABLE "credentials" ADD CONSTRAINT "credentials_revoked_by_id_fkey"
  FOREIGN KEY ("revoked_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
