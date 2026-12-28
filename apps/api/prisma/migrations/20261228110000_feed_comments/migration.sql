CREATE TABLE feed_comments (
  id UUID PRIMARY KEY,
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  event_key TEXT NOT NULL,
  parent_id UUID REFERENCES feed_comments(id) ON DELETE SET NULL ON UPDATE CASCADE,
  body VARCHAR(1000) NOT NULL CHECK(length(trim(body))>0),
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX feed_comments_owner_id_event_key_created_at_id_idx ON feed_comments(owner_id,event_key,created_at,id);
CREATE INDEX feed_comments_author_id_idx ON feed_comments(author_id);
CREATE INDEX feed_comments_parent_id_idx ON feed_comments(parent_id);
CREATE FUNCTION notify_comment_thread() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  subject uuid := coalesce(NEW.owner_id, OLD.owner_id);
  category text := split_part(coalesce(NEW.event_key,OLD.event_key),':',1);
BEGIN
  PERFORM pg_notify('lingostep_feed',subject::text);
  PERFORM pg_notify('lingostep_feed',f.follower_id::text)
    FROM learner_follows f JOIN users u ON u.id=f.followed_id
    WHERE f.followed_id=subject AND u.profile_public AND u.status='active'
      AND CASE category WHEN 'course' THEN u.share_courses WHEN 'badge' THEN u.share_badges
        WHEN 'level' THEN u.share_title ELSE u.share_milestones END;
  RETURN NULL;
END $$;
CREATE TRIGGER feed_comment_live AFTER INSERT OR DELETE ON feed_comments
FOR EACH ROW EXECUTE FUNCTION notify_comment_thread();
