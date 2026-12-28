-- Transactional invalidations only. Never put names, activity details or scores on the socket.
CREATE FUNCTION publish_learning_feed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  subject uuid;
  category text := TG_ARGV[0];
BEGIN
  IF TG_TABLE_NAME = 'learner_follows' THEN
    PERFORM pg_notify('lingostep_feed',coalesce(NEW.follower_id,OLD.follower_id)::text);
    RETURN NULL;
  ELSIF TG_TABLE_NAME = 'users' THEN
    subject := NEW.id;
  ELSIF TG_TABLE_NAME = 'feed_cheers' THEN
    subject := coalesce(NEW.owner_id,OLD.owner_id);
    category := split_part(coalesce(NEW.event_key,OLD.event_key),':',1);
  ELSE
    subject := coalesce(NEW.user_id,OLD.user_id);
  END IF;

  PERFORM pg_notify('lingostep_feed',f.follower_id::text)
  FROM learner_follows f JOIN users u ON u.id=f.followed_id
  WHERE f.followed_id=subject AND (
    category='profile' OR
    (u.profile_public AND u.status='active' AND CASE category
      WHEN 'badge' THEN u.share_badges
      WHEN 'course' THEN u.share_courses
      WHEN 'level' THEN u.share_title
      WHEN 'activity' THEN u.share_milestones OR u.share_title
      ELSE u.share_milestones END)
  );
  RETURN NULL;
END $$;

CREATE TRIGGER live_feed_cheers AFTER INSERT OR DELETE ON feed_cheers
FOR EACH ROW EXECUTE FUNCTION publish_learning_feed('cheer');
CREATE TRIGGER live_feed_follows AFTER INSERT OR DELETE ON learner_follows
FOR EACH ROW EXECUTE FUNCTION publish_learning_feed('follow');
CREATE TRIGGER live_feed_profiles AFTER UPDATE OF profile_public,share_title,share_milestones,
  share_courses,share_avatar,share_badges,selected_title_tier,display_name,avatar,status ON users
FOR EACH ROW EXECUTE FUNCTION publish_learning_feed('profile');
CREATE TRIGGER live_feed_badges AFTER INSERT OR DELETE ON flashcard_badges
FOR EACH ROW EXECUTE FUNCTION publish_learning_feed('badge');
CREATE TRIGGER live_feed_activity AFTER INSERT OR UPDATE OF reviewed,correct OR DELETE ON flashcard_activity
FOR EACH ROW EXECUTE FUNCTION publish_learning_feed('activity');
CREATE TRIGGER live_feed_goals AFTER INSERT OR UPDATE OF target OR DELETE ON flashcard_goals
FOR EACH ROW EXECUTE FUNCTION publish_learning_feed('activity');
CREATE TRIGGER live_feed_courses AFTER INSERT OR UPDATE OF status,completed_at OR DELETE ON enrollments
FOR EACH ROW EXECUTE FUNCTION publish_learning_feed('course');
CREATE TRIGGER live_feed_tests AFTER INSERT OR UPDATE OF submitted_at OR DELETE ON attempts
FOR EACH ROW EXECUTE FUNCTION publish_learning_feed('tests');
