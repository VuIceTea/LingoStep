ALTER TABLE direct_messages
 ADD COLUMN reply_id BIGINT REFERENCES direct_messages(id) ON DELETE SET NULL ON UPDATE CASCADE,
 ADD COLUMN sender_hidden BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN recipient_hidden BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN recalled_at TIMESTAMPTZ(3),
 ADD COLUMN sender_reaction TEXT,
 ADD COLUMN recipient_reaction TEXT;
CREATE INDEX direct_messages_reply_id_idx ON direct_messages(reply_id);
