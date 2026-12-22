import { reviewAttempt } from './review-attempt.js';
import type { Prisma } from '../generated/prisma/client.js';
export async function reviewSummary(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
) {
  const review = await reviewAttempt(tx, userId, id);
  const sections = review.sections.map((section) => {
    const questions = section.groups.flatMap((g) => g.questions);
    const counts = {
      total: questions.length,
      correct: 0,
      incorrect: 0,
      unanswered: 0,
      unclassified: 0,
    };
    for (const q of questions) {
      if (!q.answered) counts.unanswered++;
      else if (q.is_correct === true) counts.correct++;
      else if (q.is_correct === false) counts.incorrect++;
      else counts.unclassified++;
    }
    return {
      section_id: section.section_id,
      title: section.title,
      position: section.position,
      ...counts,
    };
  });
  const totals = sections.reduce(
    (a, s) => ({
      total: a.total + s.total,
      correct: a.correct + s.correct,
      incorrect: a.incorrect + s.incorrect,
      unanswered: a.unanswered + s.unanswered,
      unclassified: a.unclassified + s.unclassified,
    }),
    { total: 0, correct: 0, incorrect: 0, unanswered: 0, unclassified: 0 },
  );
  return { id, totals, sections };
}
