export type Value = number[] | string;
export type Answer = { indexes?: number[]; text?: string };
export type Question = {
  id: string;
  prompt_md: string;
  choices: string[] | null;
  image_id?: string;
  subtype: string;
  correct_answer?: { correctIndexes?: number[]; acceptedAnswers?: string[] };
  explanation_md?: string;
  is_correct?: boolean | null;
};
export type Group = {
  id: string;
  prompt_md: string | null;
  audio_id?: string;
  questions: Question[];
};
export type Section = {
  id: string;
  title: string;
  skill: string;
  questionGroups: Group[];
};
export type Paper = {
  title: string;
  exam_code?: string;
  test_id?: string;
  revision: number;
  sections: Section[];
  answers: { question_id: string; answer: Answer }[];
};
export type Clock = { can_answer: boolean; remaining_ms: number | null };
export type Result = {
  status: string;
  overall_score: number | null;
  scaled_score: number | null;
  sections: {
    title: string;
    raw_points: number | null;
    max_points: number;
    scaled_points: number | null;
  }[];
};
type ReviewQuestion = Omit<Question, 'choices'> & {
  choices: { choices?: string[] } | null;
  answer: Answer | null;
};
type Review = {
  sections: {
    section_id: string;
    title: string;
    groups: (Omit<Group, 'questions'> & { questions: ReviewQuestion[] })[];
  }[];
};
export function reviewPaper(data: Review, previous?: Paper): Paper {
  const answers: Paper['answers'] = [];
  const sections = data.sections.map((s, j) => ({
    id: s.section_id,
    title: s.title,
    skill: previous?.sections[j]?.skill || '',
    questionGroups: s.groups.map((g) => ({
      ...g,
      questions: g.questions.map((q) => {
        if (q.answer) answers.push({ question_id: q.id, answer: q.answer });
        return { ...q, choices: q.choices?.choices ?? null };
      }),
    })),
  }));
  return {
    ...previous,
    title: previous?.title || 'Xem lại bài thi',
    revision: 0,
    sections,
    answers,
  };
}
export function present(v: Value | undefined) {
  return typeof v === 'string' ? !!v.trim() : !!v?.length;
}
export function encode(v: Value) {
  return !present(v)
    ? null
    : Array.isArray(v)
      ? { type: 'choice', indexes: v }
      : { type: 'text', text: v };
}
export function duration(n: number) {
  const part = (i: number) => String(Math.floor(i)).padStart(2, '0');
  return (
    (n >= 3600 ? part(n / 3600) + ':' : '') +
    part((n % 3600) / 60) +
    ':' +
    part(n % 60)
  );
}
