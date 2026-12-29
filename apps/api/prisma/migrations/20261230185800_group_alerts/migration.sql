-- AlterTable
ALTER TABLE "study_group_members" ADD COLUMN     "muted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "read_through" BIGINT NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "study_group_messages" ADD COLUMN     "mentions" UUID[] DEFAULT ARRAY[]::UUID[];

UPDATE study_group_members m SET read_through = COALESCE(
  (SELECT MAX(id) FROM study_group_messages WHERE group_id = m.group_id), 0
);
