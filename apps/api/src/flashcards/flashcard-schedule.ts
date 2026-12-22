import type { FlashcardRating } from './dto/flashcard-review.dto.js';
const DAY = 86400000;
export function scheduleFlashcard(rating: FlashcardRating, previousDays: number, now: Date) {
  const previous = Math.max(0, Math.min(365, Math.floor(previousDays)));
  let days: number;
  switch (rating) {
    case 'again': days = 0; break;
    case 'hard': days = Math.max(1, Math.round(previous * 1.2)); break;
    case 'good': days = previous === 0 ? 1 : previous === 1 ? 3 : Math.round(previous * 2); break;
    case 'easy': days = previous === 0 ? 4 : Math.max(4, Math.round(previous * 2.5)); break;
  }
  days = Math.min(365, days);
  return { interval_days: days, due_at: new Date(now.getTime() + (rating === 'again' ? 600000 : days * DAY)) };
}
