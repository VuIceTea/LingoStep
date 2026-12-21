import { z } from 'zod';
import { Injectable } from '@nestjs/common';
const indexes = z
  .array(z.number().int().nonnegative())
  .min(1)
  .refine((values) => new Set(values).size === values.length);
const choiceKey = z.object({ correctIndexes: indexes });
const choiceAnswer = z.object({ type: z.literal('choice'), indexes });
const fillKey = z.object({
  acceptedAnswers: z.array(z.string().trim().min(1)).min(1),
});
const textAnswer = z.object({ type: z.literal('text'), text: z.string() });
// Preserve accents and punctuation while normalizing Unicode, case and whitespace.
function normalizeText(text: string) {
  return text.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase();
}
function validIndexes(values: number[], count: number) {
  return values.every((index) => index < count);
}
export type GradingMethod = 'automatic' | 'manual' | 'unsupported';
@Injectable()
export class GradingService {

  methodFor(type: string): GradingMethod {
    if (type === 'choice' || type === 'fill_blank') return 'automatic';
    if (type === 'essay') return 'manual';
    return 'unsupported';
  }

  gradeChoice(input: {
    subtype: 'single' | 'multiple';
    choiceCount: number;
    maxPoints: number;
    key: unknown;
    answer: unknown;
  }): { isCorrect: boolean; awardedPoints: number } {
    const key = choiceKey.safeParse(input.key);
    if (
      !Number.isFinite(input.maxPoints) ||
      input.maxPoints <= 0 ||
      !Number.isInteger(input.choiceCount) ||
      input.choiceCount < 2 ||
      !key.success ||
      !validIndexes(key.data.correctIndexes, input.choiceCount) ||
      (input.subtype === 'single'
        ? key.data.correctIndexes.length !== 1
        : key.data.correctIndexes.length < 2)
    ) {
      throw new Error('Cấu hình chấm trắc nghiệm không hợp lệ.');
    }
    const answer = choiceAnswer.safeParse(input.answer);
    const correct =
      answer.success &&
      validIndexes(answer.data.indexes, input.choiceCount) &&
      (input.subtype !== 'single' || answer.data.indexes.length === 1) &&
      answer.data.indexes.length === key.data.correctIndexes.length &&
      answer.data.indexes.every((index) =>
        key.data.correctIndexes.includes(index),
      );
    return { isCorrect: correct, awardedPoints: correct ? input.maxPoints : 0 };
  }

  gradeFillBlank(input: { maxPoints: number; key: unknown; answer: unknown }): {
    isCorrect: boolean;
    awardedPoints: number;
  } {
    const key = fillKey.safeParse(input.key);
    if (
      !Number.isFinite(input.maxPoints) ||
      input.maxPoints <= 0 ||
      !key.success
    )
      throw new Error('Cấu hình chấm điền từ không hợp lệ.');
    const answer = textAnswer.safeParse(input.answer);
    const normalized = answer.success ? normalizeText(answer.data.text) : '';
    const correct =
      normalized.length > 0 &&
      key.data.acceptedAnswers.some(
        (value) => normalizeText(value) === normalized,
      );
    return { isCorrect: correct, awardedPoints: correct ? input.maxPoints : 0 };
  }

  summarizeSection(
    rows: Array<{
      maxPoints: number;
      awardedPoints: number | null;
      pending: boolean;
    }>,
  ) {
    let maxCents = 0,
      earnedCents = 0,
      pendingCount = 0;
    for (const row of rows) {
      const cents = (n: number) => {
        const value = Math.round(n * 100);
        if (
          !Number.isFinite(n) ||
          n < 0 ||
          Math.abs(value - n * 100) > 0.000001 ||
          !Number.isSafeInteger(value)
        )
          throw new Error('Điểm không hợp lệ.');
        return value;
      };
      const max = cents(row.maxPoints),
        earned = cents(row.awardedPoints ?? 0);
      if (max === 0 || earned > max || (row.pending && earned !== 0))
        throw new Error('Điểm câu hỏi không hợp lệ.');
      maxCents += max;
      earnedCents += earned;
      if (!Number.isSafeInteger(maxCents) || !Number.isSafeInteger(earnedCents))
        throw new Error('Tổng điểm vượt giới hạn.');
      if (row.pending) pendingCount++;
    }
    return {
      rawPoints: earnedCents / 100,
      maxPoints: maxCents / 100,
      pendingCount,
      complete: pendingCount === 0,
    };
  }

  summarizeAttempt(
    sections: Array<{
      rawPoints: number;
      maxPoints: number;
      pendingCount: number;
      complete: boolean;
    }>,
  ) {
    let earned = 0,
      max = 0,
      pendingCount = 0;
    const cents = (value: number) => {
      const n = Math.round(value * 100);
      if (
        !Number.isSafeInteger(n) ||
        value < 0 ||
        Math.abs(n - value * 100) > 0.000001
      )
        throw new Error('Điểm không hợp lệ.');
      return n;
    };
    for (const section of sections) {
      const raw = cents(section.rawPoints),
        possible = cents(section.maxPoints);
      if (
        raw > possible ||
        !Number.isSafeInteger(section.pendingCount) ||
        section.pendingCount < 0 ||
        section.complete !== (section.pendingCount === 0)
      )
        throw new Error('Điểm phần thi không hợp lệ.');
      earned += raw;
      max += possible;
      pendingCount += section.pendingCount;
      if (![earned, max, pendingCount].every(Number.isSafeInteger))
        throw new Error('Tổng điểm vượt giới hạn.');
    }
    return {
      rawPoints: earned / 100,
      maxPoints: max / 100,
      pendingCount,
      complete: pendingCount === 0,
      percentage:
        pendingCount || max === 0
          ? null
          : Math.round((earned / max) * 10000) / 100,
    };
  }
}
