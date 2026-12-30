BEGIN;
CREATE TABLE notification_campaigns (
 id UUID PRIMARY KEY, author_id UUID NOT NULL REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
 title TEXT NOT NULL, body TEXT NOT NULL, topic TEXT NOT NULL, audience TEXT NOT NULL, audience_name TEXT NOT NULL,
 in_app BOOLEAN NOT NULL, web_push BOOLEAN NOT NULL, status TEXT NOT NULL,
 scheduled_at TIMESTAMPTZ(3), sent_at TIMESTAMPTZ(3), recipients INT NOT NULL DEFAULT 0, revision INT NOT NULL DEFAULT 1,
 created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX notification_campaigns_status_scheduled_at_idx ON notification_campaigns(status,scheduled_at);
ALTER TABLE notifications ADD COLUMN campaign_id UUID REFERENCES notification_campaigns(id) ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX notifications_campaign_id_idx ON notifications(campaign_id);
CREATE OR REPLACE FUNCTION apply_notification_channels() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE pref notification_preferences%ROWTYPE;
  channel_type text := CASE WHEN NEW.type='admin_campaign' THEN NEW.data->>'preference' WHEN NEW.type='flashcards_streak' THEN 'flashcards_due' ELSE NEW.type END;
BEGIN
  SELECT * INTO pref FROM notification_preferences WHERE user_id=NEW.user_id;
  IF FOUND THEN
    NEW.in_app := NEW.in_app AND NOT (channel_type = ANY(pref.muted_in_app));
    NEW.web_push := NEW.web_push AND NOT (channel_type = ANY(pref.muted_web));
    IF channel_type='flashcards_due' AND (NOT pref.flashcard_reminders OR (NEW.type='flashcards_streak' AND NOT pref.streak_warning)) THEN
      NEW.in_app := false;
      NEW.web_push := false;
    END IF;
  END IF;
  RETURN NEW;
END $$;
COMMIT;
