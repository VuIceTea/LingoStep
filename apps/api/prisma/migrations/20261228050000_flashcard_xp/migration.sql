BEGIN;
ALTER TABLE flashcard_activity ADD COLUMN reviewed BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN correct BOOLEAN NOT NULL DEFAULT false;
UPDATE flashcard_activity d SET reviewed=true
FROM flashcard_reviews r JOIN flashcards c ON c.id=r.flashcard_id
WHERE d.user_id=c.user_id AND d.card_id=r.flashcard_id
 AND d.day=(r.reviewed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
UPDATE flashcard_activity d SET correct=true
FROM practice_answers a JOIN practice_sessions s ON s.id=a.session_id
WHERE a.correct AND d.user_id=s.user_id AND d.card_id=a.card_id
 AND d.day=(a.answered_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
COMMIT;
