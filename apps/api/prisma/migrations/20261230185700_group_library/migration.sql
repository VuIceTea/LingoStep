-- AlterTable
ALTER TABLE "study_group_messages" ADD COLUMN     "pinned_at" TIMESTAMPTZ(3),
ADD COLUMN     "recalled_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "study_group_hidden" (
    "message_id" BIGINT NOT NULL,
    "user_id" UUID NOT NULL,

    CONSTRAINT "study_group_hidden_pkey" PRIMARY KEY ("message_id","user_id")
);

-- CreateIndex
CREATE INDEX "study_group_hidden_user_id_idx" ON "study_group_hidden"("user_id");

-- CreateIndex
CREATE INDEX "study_group_messages_group_id_pinned_at_idx" ON "study_group_messages"("group_id", "pinned_at");

-- AddForeignKey
ALTER TABLE "study_group_hidden" ADD CONSTRAINT "study_group_hidden_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "study_group_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_group_hidden" ADD CONSTRAINT "study_group_hidden_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
