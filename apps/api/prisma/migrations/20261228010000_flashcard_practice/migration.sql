BEGIN;
CREATE TABLE practice_sessions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  token UUID NOT NULL,
  mode TEXT NOT NULL,
  total INTEGER NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX practice_sessions_user_id_token_key ON practice_sessions(user_id, token);
CREATE INDEX practice_sessions_user_id_created_at_idx ON practice_sessions(user_id, created_at);
CREATE TABLE practice_answers (
  session_id UUID NOT NULL REFERENCES practice_sessions(id) ON DELETE CASCADE ON UPDATE CASCADE,
  position INTEGER NOT NULL,
  card_id UUID NOT NULL,
  front TEXT NOT NULL,
  back TEXT NOT NULL,
  answer TEXT NOT NULL,
  correct BOOLEAN NOT NULL,
  PRIMARY KEY (session_id, position)
);
COMMIT;
