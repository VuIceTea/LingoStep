BEGIN;
ALTER TABLE notification_preferences
  ADD COLUMN muted_in_app TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN muted_web TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE notifications
  ADD COLUMN in_app BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN web_push BOOLEAN NOT NULL DEFAULT true;
-- Freeze channel eligibility on insert, including notices created by SQL triggers.
CREATE FUNCTION apply_notification_channels() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE pref notification_preferences%ROWTYPE;
BEGIN
  SELECT * INTO pref FROM notification_preferences WHERE user_id=NEW.user_id;
  IF FOUND THEN
    NEW.in_app := NOT (NEW.type = ANY(pref.muted_in_app));
    NEW.web_push := NOT (NEW.type = ANY(pref.muted_web));
    IF NEW.type='flashcards_due' AND NOT pref.flashcard_reminders THEN
      NEW.in_app := false;
      NEW.web_push := false;
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER set_notification_channels BEFORE INSERT ON notifications
FOR EACH ROW EXECUTE FUNCTION apply_notification_channels();
CREATE OR REPLACE FUNCTION publish_notification_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.in_app THEN PERFORM pg_notify('lingostep_notifications',NEW.user_id::text); END IF;
  RETURN NEW;
END $$;
COMMIT;
