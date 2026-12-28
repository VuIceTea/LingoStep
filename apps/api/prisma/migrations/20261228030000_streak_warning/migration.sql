BEGIN;
ALTER TABLE notification_preferences
 ADD COLUMN streak_warning BOOLEAN NOT NULL DEFAULT true,
 ADD COLUMN streak_time TEXT NOT NULL DEFAULT '21:00';
CREATE INDEX flashcard_activity_day_idx ON flashcard_activity(day);
CREATE OR REPLACE FUNCTION apply_notification_channels() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE pref notification_preferences%ROWTYPE;
  channel_type text := CASE WHEN NEW.type='flashcards_streak' THEN 'flashcards_due' ELSE NEW.type END;
BEGIN
  SELECT * INTO pref FROM notification_preferences WHERE user_id=NEW.user_id;
  IF FOUND THEN
    NEW.in_app := NOT (channel_type = ANY(pref.muted_in_app));
    NEW.web_push := NOT (channel_type = ANY(pref.muted_web));
    IF channel_type='flashcards_due' AND (NOT pref.flashcard_reminders OR (NEW.type='flashcards_streak' AND NOT pref.streak_warning)) THEN
      NEW.in_app := false;
      NEW.web_push := false;
    END IF;
  END IF;
  RETURN NEW;
END $$;
COMMIT;
