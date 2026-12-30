BEGIN;
ALTER TABLE media_assets ADD COLUMN filename TEXT;
INSERT INTO media_assets (id,uploader_id,object_key,filename,kind,mime_type,size_bytes,status,created_at,updated_at)
SELECT d.id,c.owner_id,d.object_key,d.name,'document','application/octet-stream',d.size,'ready',d.created_at,d.created_at
FROM lesson_documents d JOIN lessons l ON l.id=d.lesson_id JOIN courses c ON c.id=l.course_id;
ALTER TABLE lesson_documents DROP CONSTRAINT lesson_documents_object_key_key,
ADD CONSTRAINT lesson_documents_object_key_fkey FOREIGN KEY (object_key) REFERENCES media_assets(object_key) ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX lesson_documents_lesson_id_object_key_key ON lesson_documents(lesson_id,object_key);
CREATE INDEX lesson_documents_object_key_idx ON lesson_documents(object_key);
COMMIT;
