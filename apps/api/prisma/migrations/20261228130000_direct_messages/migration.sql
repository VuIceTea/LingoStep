CREATE TABLE direct_messages (
 id BIGSERIAL PRIMARY KEY,
 sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
 recipient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
 body TEXT,
 lesson_id UUID REFERENCES lessons(id) ON DELETE SET NULL ON UPDATE CASCADE,
 created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 read_at TIMESTAMPTZ(3),
 CHECK(sender_id <> recipient_id),
 CHECK(body IS NULL OR (lesson_id IS NULL AND length(body) BETWEEN 1 AND 2000))
);
CREATE INDEX direct_messages_sender_id_recipient_id_id_idx ON direct_messages(sender_id,recipient_id,id);
CREATE INDEX direct_messages_recipient_id_sender_id_id_idx ON direct_messages(recipient_id,sender_id,id);
