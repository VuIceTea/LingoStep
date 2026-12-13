/*
  Warnings:

  - The primary key for the `attempt_answers` table will be changed. If it partially fails, the table could be left without primary key constraint.

*/
-- AlterTable
ALTER TABLE "attempt_answers" DROP CONSTRAINT "attempt_answers_pkey",
ADD CONSTRAINT "attempt_answers_pkey" PRIMARY KEY ("attempt_id", "question_id");
