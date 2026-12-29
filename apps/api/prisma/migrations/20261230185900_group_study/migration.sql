-- AlterTable
ALTER TABLE "study_group_messages" ADD COLUMN     "choices" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "resource_path" TEXT,
ADD COLUMN     "starts_at" TIMESTAMPTZ(3),
ADD COLUMN     "study_kind" TEXT;

-- CreateTable
CREATE TABLE "group_deck_snapshots" (
    "message_id" BIGINT NOT NULL,
    "cards" JSONB NOT NULL,

    CONSTRAINT "group_deck_snapshots_pkey" PRIMARY KEY ("message_id")
);

-- CreateTable
CREATE TABLE "study_responses" (
    "message_id" BIGINT NOT NULL,
    "user_id" UUID NOT NULL,
    "vote" INTEGER,
    "remind_at" TIMESTAMPTZ(3),
    "sent_at" TIMESTAMPTZ(3),

    CONSTRAINT "study_responses_pkey" PRIMARY KEY ("message_id","user_id")
);

-- CreateIndex
CREATE INDEX "study_responses_sent_at_remind_at_idx" ON "study_responses"("sent_at", "remind_at");

-- CreateIndex
CREATE INDEX "study_group_messages_group_id_starts_at_idx" ON "study_group_messages"("group_id", "starts_at");

-- AddForeignKey
ALTER TABLE "group_deck_snapshots" ADD CONSTRAINT "group_deck_snapshots_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "study_group_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_responses" ADD CONSTRAINT "study_responses_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "study_group_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_responses" ADD CONSTRAINT "study_responses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
