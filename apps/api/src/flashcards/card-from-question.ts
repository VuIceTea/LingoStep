import { z } from 'zod';
const choices = z.object({ choices: z.array(z.string().min(1)).min(2) });
const choiceKey = z.object({ correctIndexes: z.array(z.number().int().nonnegative()).min(1) });
const fillKey = z.object({ acceptedAnswers: z.array(z.string().trim().min(1)).min(1) });

type Question = {
  type: string; prompt_md: string; choices: unknown; correct_answer: unknown; explanation_md: string | null;
};
export function cardFromQuestion(q: Question, context: string | null) {
  let front = context ? context + '\n\n' + q.prompt_md : q.prompt_md;
  let back: string;
  if (q.type === 'choice') {
    const config = choices.safeParse(q.choices), key = choiceKey.safeParse(q.correct_answer);
    if (!config.success || !key.success || key.data.correctIndexes.some(i => i >= config.data.choices.length)) return null;
    front += '\n\n' + config.data.choices.map((v, i) => (i + 1) + '. ' + v).join('\n');
    back = key.data.correctIndexes.map(i => (i + 1) + '. ' + config.data.choices[i]).join('\n');
  } else if (q.type === 'fill_blank') {
    const key = fillKey.safeParse(q.correct_answer);
    if (!key.success) return null;
    back = key.data.acceptedAnswers.join(' / ');
  } else return null;
  if (q.explanation_md) back += '\n\n' + q.explanation_md;
  return { front, back };
}
