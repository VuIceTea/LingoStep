CREATE TABLE learner_follows (
  follower_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  followed_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (follower_id, followed_id),
  CHECK (follower_id <> followed_id)
);
CREATE INDEX learner_follows_followed_id_created_at_idx ON learner_follows(followed_id,created_at);
CREATE INDEX learner_follows_follower_id_created_at_idx ON learner_follows(follower_id,created_at);
