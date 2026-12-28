ALTER TABLE users ADD COLUMN share_courses BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE feed_cheers (
  actor_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  event_key TEXT NOT NULL,
  PRIMARY KEY(owner_id,event_key,actor_id),
  CHECK (actor_id <> owner_id)
);
CREATE INDEX feed_cheers_actor_id_idx ON feed_cheers(actor_id);
