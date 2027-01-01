CREATE TABLE "trusted_devices" (
"id" UUID PRIMARY KEY,
"user_id" UUID NOT NULL REFERENCES "admin_mfa"("user_id") ON DELETE CASCADE ON UPDATE CASCADE,
"digest" TEXT NOT NULL UNIQUE,
"device" TEXT NOT NULL,
"kind" TEXT NOT NULL,
"ip" TEXT,
"created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
"used_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
"expires_at" TIMESTAMPTZ(3) NOT NULL
);
CREATE INDEX "trusted_devices_user_id_expires_at_idx" ON "trusted_devices"("user_id","expires_at");
