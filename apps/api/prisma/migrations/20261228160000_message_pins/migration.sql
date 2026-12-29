ALTER TABLE direct_messages ADD COLUMN pinned_at TIMESTAMPTZ(3);
CREATE INDEX direct_messages_pins ON direct_messages(sender_id, recipient_id, pinned_at DESC) WHERE pinned_at IS NOT NULL;
