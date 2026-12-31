BEGIN;
ALTER TABLE users ADD COLUMN locked_until timestamptz(3);
CREATE INDEX users_lock_deadline ON users(locked_until) WHERE locked_until IS NOT NULL;
ALTER TABLE chat_reports ADD COLUMN decision text, ADD COLUMN decision_note text,
DROP CONSTRAINT chat_reports_status_check,
ADD CONSTRAINT chat_reports_status_check CHECK(status IN ('pending','reviewing','resolved','dismissed'));
DROP INDEX chat_reports_pending;
CREATE UNIQUE INDEX chat_reports_pending ON chat_reports(reporter_id,subject_id,coalesce(message_id,0)) WHERE status IN ('pending','reviewing');
COMMIT;