CREATE TABLE "push_delivery_retries" (
 "id" UUID NOT NULL, "delivery_id" UUID NOT NULL, "actor_id" UUID NOT NULL,
 "reason" TEXT NOT NULL, "previous_attempts" INTEGER NOT NULL, "previous_error" TEXT,
 "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "push_delivery_retries_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "push_delivery_retries_delivery_id_created_at_idx" ON "push_delivery_retries"("delivery_id","created_at");
ALTER TABLE "push_delivery_retries" ADD CONSTRAINT "push_delivery_retries_delivery_id_fkey" FOREIGN KEY ("delivery_id") REFERENCES "push_deliveries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "push_delivery_retries" ADD CONSTRAINT "push_delivery_retries_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
