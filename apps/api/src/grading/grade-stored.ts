import type { Prisma } from '../generated/prisma/client.js';
import type { GradingService } from './grading.service.js';
export async function gradeStored(
  tx: Prisma.TransactionClient,
  grading: GradingService,
  id: string,
) {
  const locked = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM attempts WHERE id = ${id}::uuid FOR UPDATE`;
  if (!locked.length) return;
  const attempt = await tx.attempt.findUnique({
    where: { id },
    select: {
      status: true,
      attemptSections: {
        select: {
          section_id: true,
          testSection: {
            select: {
              grading_mode: true,
              questionGroups: {
                select: {
                  questions: {
                    select: {
                      id: true,
                      type: true,
                      subtype: true,
                      choice_config: true,
                      max_points: true,
                      answerKeys: { select: { key_data: true } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!attempt || attempt.status !== 'submitted') return;
  const answers = await tx.attemptAnswer.findMany({
    where: { attempt_id: id },
    select: { question_id: true, answer_date: true },
  });
  const byId = new Map(answers.map((a) => [a.question_id, a.answer_date]));
  const summaries = [];
  for (const section of attempt.attemptSections) {
    const rows = [];
    for (const q of section.testSection.questionGroups.flatMap(
      (g) => g.questions,
    )) {
      const maxPoints = q.max_points.toNumber(),
        answer = byId.get(q.id) ?? null;
      const pending =
        section.testSection.grading_mode === 'manual' ||
        grading.methodFor(q.type) !== 'automatic';
      let result = { isCorrect: false, awardedPoints: 0 };
      if (!pending) {
        const key = q.answerKeys[0]?.key_data;
        if (q.type === 'choice') {
          const config = q.choice_config as { choices?: unknown[] } | null;
          result = grading.gradeChoice({
            subtype: q.subtype === 'multiple' ? 'multiple' : 'single',
            choiceCount: config?.choices?.length ?? 0,
            maxPoints,
            key,
            answer,
          });
        } else result = grading.gradeFillBlank({ maxPoints, key, answer });
        if (byId.has(q.id))
          await tx.attemptAnswer.update({
            where: {
              attempt_id_question_id: { attempt_id: id, question_id: q.id },
            },
            data: {
              is_correct: result.isCorrect,
              awarded_points: result.awardedPoints,
            },
          });
      }
      rows.push({
        maxPoints,
        awardedPoints: pending ? null : result.awardedPoints,
        pending,
      });
    }
    const summary = grading.summarizeSection(rows);
    summaries.push(summary);
    await tx.attemptSection.update({
      where: {
        attempt_id_section_id: {
          attempt_id: id,
          section_id: section.section_id,
        },
      },
      data: {
        raw_points: summary.rawPoints,
        grading_status: summary.complete ? 'graded' : 'pending',
      },
    });
  }
  const total = grading.summarizeAttempt(summaries);
  await tx.attempt.update({
    where: { id },
    data: {
      overall_score: total.complete ? total.rawPoints : null,
      graded_at: total.complete ? new Date() : null,
      status: total.complete ? 'graded' : 'pending_review',
    },
  });
}
