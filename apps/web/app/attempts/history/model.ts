export type HistoryItem = {
  id: string;
  mode: string;
  status: string;
  submitted_at: string;
  title: string;
  exam: string;
  version: string;
  sections: string[];
  part: string;
  seconds: number;
  score: number | null;
  maximum: number;
  total: number;
  correct: number;
  incorrect: number;
  unanswered: number;
};
