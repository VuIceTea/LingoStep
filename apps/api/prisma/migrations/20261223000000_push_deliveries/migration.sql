ALTER TABLE "notifications" ADD COLUMN "push_enqueued_at" TIMESTAMPTZ(3);
UPDATE "notifications" SET "push_enqueued_at" = "created_at";
ALTER TABLE "push_devices" ADD COLUMN "disabled_at" TIMESTAMPTZ(3);
CREATE TABLE "push_deliveries" (
 "id" UUID NOT NULL, "notification_id" UUID NOT NULL, "device_id" UUID NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'pending', "attempts" INTEGER NOT NULL DEFAULT 0,
 "next_attempt_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "lease_until" TIMESTAMPTZ(3), "lease_token" UUID, "expo_receipt_id" TEXT, "last_error_code" TEXT,
 "sent_at" TIMESTAMPTZ(3), "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "push_deliveries_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "push_deliveries_notification_id_device_id_key" ON "push_deliveries"("notification_id","device_id");
CREATE INDEX "push_deliveries_status_next_attempt_at_idx" ON "push_deliveries"("status","next_attempt_at");
ALTER TABLE "push_deliveries" ADD CONSTRAINT "push_deliveries_notification_id_fkey" FOREIGN KEY ("notification_id") REFERENCES "notifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "push_deliveries" ADD CONSTRAINT "push_deliveries_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "push_devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
