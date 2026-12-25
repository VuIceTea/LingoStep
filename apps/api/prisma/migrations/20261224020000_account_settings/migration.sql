ALTER TABLE users ADD COLUMN birthday DATE, ADD COLUMN gender TEXT, ADD COLUMN avatar TEXT, ADD COLUMN has_password BOOLEAN NOT NULL DEFAULT true;
UPDATE users SET has_password=false WHERE EXISTS (SELECT 1 FROM social_identities s WHERE s.user_id=users.id);
ALTER TABLE sessions ADD COLUMN device TEXT;
