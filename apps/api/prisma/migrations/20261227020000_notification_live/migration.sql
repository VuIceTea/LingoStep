BEGIN;
-- Identical payloads in one transaction are coalesced (including read-all).
CREATE FUNCTION publish_notification_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_notify('lingostep_notifications',NEW.user_id::text);
  RETURN NEW;
END $$;
CREATE TRIGGER live_notification_new AFTER INSERT ON notifications
FOR EACH ROW EXECUTE FUNCTION publish_notification_change();
CREATE TRIGGER live_notification_read AFTER UPDATE OF read_at ON notifications
FOR EACH ROW WHEN (NEW.read_at IS DISTINCT FROM OLD.read_at)
EXECUTE FUNCTION publish_notification_change();
COMMIT;
