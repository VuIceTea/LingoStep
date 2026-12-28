ALTER TABLE users ADD COLUMN message_policy TEXT NOT NULL DEFAULT 'everyone' CHECK (message_policy IN ('everyone','following','nobody'));
CREATE TABLE chat_preferences(
 owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
 peer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
 blocked BOOLEAN NOT NULL DEFAULT FALSE,
 muted BOOLEAN NOT NULL DEFAULT FALSE,
 PRIMARY KEY(owner_id,peer_id), CHECK(owner_id<>peer_id)
);
CREATE TABLE chat_reports(
 id UUID PRIMARY KEY,
 reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
 subject_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
 message_id BIGINT REFERENCES direct_messages(id) ON DELETE SET NULL ON UPDATE CASCADE,
 reason TEXT NOT NULL, details TEXT NOT NULL, evidence TEXT,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','resolved','dismissed')),
 created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 reviewed_at TIMESTAMPTZ(3),reviewer_id UUID REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
 CHECK(reporter_id<>subject_id)
);
CREATE INDEX chat_reports_status_created_at_idx ON chat_reports(status,created_at);
CREATE UNIQUE INDEX chat_reports_pending ON chat_reports(reporter_id,subject_id,coalesce(message_id,0)) WHERE status='pending';
