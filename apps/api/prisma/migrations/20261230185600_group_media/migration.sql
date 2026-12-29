-- AlterTable
ALTER TABLE "study_group_messages" ADD COLUMN     "duration_ms" INTEGER,
ADD COLUMN     "file_key" TEXT,
ADD COLUMN     "file_name" TEXT,
ADD COLUMN     "file_size" INTEGER,
ADD COLUMN     "file_type" TEXT,
ADD COLUMN     "reply_id" BIGINT;

-- CreateTable
CREATE TABLE "study_group_reactions" (
    "message_id" BIGINT NOT NULL,
    "user_id" UUID NOT NULL,
    "emoji" VARCHAR(12) NOT NULL,

    CONSTRAINT "study_group_reactions_pkey" PRIMARY KEY ("message_id","user_id")
);

-- CreateIndex
CREATE INDEX "study_group_messages_reply_id_idx" ON "study_group_messages"("reply_id");

-- AddForeignKey
ALTER TABLE "study_group_messages" ADD CONSTRAINT "study_group_messages_reply_id_fkey" FOREIGN KEY ("reply_id") REFERENCES "study_group_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_group_reactions" ADD CONSTRAINT "study_group_reactions_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "study_group_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_group_reactions" ADD CONSTRAINT "study_group_reactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
