import { describe, expect, it } from 'vitest';
import { cardFromQuestion } from './card-from-question.js';

describe('card from question', () => {
  it('formats choices, correct answers and explanation', () => {
    const card = cardFromQuestion({ type: 'choice', prompt_md: 'Choose',
      choices: { choices: ['go', 'went'] }, correct_answer: { correctIndexes: [1] }, explanation_md: 'Past tense',
    }, 'Read this');
    expect(card?.front).toContain('Read this');
    expect(card?.front).toContain('2. went');
    expect(card?.back).toContain('2. went');
    expect(card?.back).toContain('Past tense');
  });
  it('formats accepted fill blank answers', () => {
    expect(cardFromQuestion({ type: 'fill_blank', prompt_md: 'I ___',
      choices: null, correct_answer: { acceptedAnswers: ['am', 'am here'] }, explanation_md: null,
    }, null)).toEqual({ front: 'I ___', back: 'am / am here' });
  });
  it('skips invalid keys and unsupported questions', () => {
    const base = { prompt_md: 'Question', choices: { choices: ['A', 'B'] }, explanation_md: null };
    expect(cardFromQuestion({ ...base, type: 'choice', correct_answer: { correctIndexes: [5] } }, null)).toBeNull();
    expect(cardFromQuestion({ ...base, type: 'essay', correct_answer: null }, null)).toBeNull();
  });
});
