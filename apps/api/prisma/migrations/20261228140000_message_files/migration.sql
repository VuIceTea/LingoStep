ALTER TABLE direct_messages
 ADD COLUMN file_key TEXT,
 ADD COLUMN file_name TEXT,
 ADD COLUMN file_type TEXT,
 ADD COLUMN file_size INTEGER,
 ADD COLUMN duration_ms INTEGER,
 ADD CONSTRAINT direct_messages_file_check CHECK (
 (file_key IS NULL AND file_name IS NULL AND file_type IS NULL AND file_size IS NULL AND duration_ms IS NULL)
 OR (file_key IS NOT NULL AND file_name IS NOT NULL AND file_type IS NOT NULL AND file_size IS NOT NULL AND file_size BETWEEN 1 AND 10485760 AND body IS NULL AND lesson_id IS NULL)
 );
