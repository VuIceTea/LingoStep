CREATE TABLE "push_devices" (
 "id" UUID NOT NULL, "user_id" UUID NOT NULL, "installation_id" UUID NOT NULL,
 "platform" TEXT NOT NULL, "provider" TEXT NOT NULL, "destination" JSONB NOT NULL,
 "destination_hash" TEXT NOT NULL, "last_seen_at" TIMESTAMPTZ(3) NOT NULL,
 "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "push_devices_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "push_devices_destination_hash_key" ON "push_devices"("destination_hash");
CREATE UNIQUE INDEX "push_devices_user_id_installation_id_key" ON "push_devices"("user_id","installation_id");
CREATE INDEX "push_devices_user_id_updated_at_idx" ON "push_devices"("user_id","updated_at");
ALTER TABLE "push_devices" ADD CONSTRAINT "push_devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
