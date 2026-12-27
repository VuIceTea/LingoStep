BEGIN;
CREATE TABLE flashcard_goals (
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
 day DATE NOT NULL,
 target INTEGER NOT NULL CHECK (target BETWEEN 1 AND 500),
 PRIMARY KEY(user_id, day)
);
CREATE TABLE flashcard_activity (
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
 day DATE NOT NULL,
 card_id UUID NOT NULL,
 PRIMARY KEY(user_id, day, card_id)
);
INSERT INTO flashcard_activity
SELECT c.user_id, (r.reviewed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, r.flashcard_id
FROM flashcard_reviews r JOIN flashcards c ON c.id=r.flashcard_id
UNION
SELECT s.user_id, (s.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, a.card_id
FROM practice_answers a JOIN practice_sessions s ON s.id=a.session_id;
COMMIT;
