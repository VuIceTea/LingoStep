BEGIN;
CREATE TABLE flashcard_badges (
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
 code TEXT NOT NULL,
 earned_on DATE NOT NULL,
 PRIMARY KEY(user_id, code)
);
ALTER TABLE practice_answers ADD COLUMN answered_at TIMESTAMPTZ(3);
UPDATE practice_answers a SET answered_at=s.created_at FROM practice_sessions s WHERE s.id=a.session_id;
ALTER TABLE practice_answers ALTER COLUMN answered_at SET DEFAULT CURRENT_TIMESTAMP, ALTER COLUMN answered_at SET NOT NULL;
COMMIT;
