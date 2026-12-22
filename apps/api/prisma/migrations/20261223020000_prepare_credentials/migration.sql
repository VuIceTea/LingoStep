ALTER TABLE "credentials" ALTER COLUMN "chain_id" DROP NOT NULL,
 ALTER COLUMN "contract_address" DROP NOT NULL;
CREATE UNIQUE INDEX "credentials_enrollment_id_key" ON "credentials"("enrollment_id");
