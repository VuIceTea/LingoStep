import { z } from 'zod';
import { Injectable } from '@nestjs/common';
const indexes = z
  .array(z.number().int().nonnegative())
  .min(1)
  .refine((values) => new Set(values).size === values.length);
const choiceKey = z.object({ correctIndexes: indexes });
const choiceAnswer = z.object({ type: z.literal('choice'), indexes });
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
}
