ALTER TABLE "SupportTicket" ADD COLUMN rating INTEGER CHECK (rating BETWEEN 1 AND 5), ADD COLUMN feedback TEXT;
ALTER TABLE "SupportMessage" ADD COLUMN filename TEXT, ADD COLUMN mime TEXT, ADD COLUMN attachment BYTEA;

-- Signals are delivered only after commit. No message or attachment leaves the API.
CREATE FUNCTION support_changes() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
 t "SupportTicket"%ROWTYPE;
 student_notice text;
 admin_notice text;
 recipient uuid;
 assignee uuid;
BEGIN
 IF TG_TABLE_NAME='SupportMessage' THEN
   SELECT * INTO t FROM "SupportTicket" WHERE id=NEW.ticket_id;
   IF NOT NEW.internal THEN
     IF NEW.author_id=t.student_id THEN
       admin_notice:='Học viên đã gửi yêu cầu hoặc phản hồi mới';
       assignee:=t.owner_id;
     ELSE
       student_notice:='Bạn có phản hồi mới từ LingoStep';
     END IF;
   END IF;
 ELSE
   t:=NEW;
   IF NEW.rating IS NOT NULL AND OLD.rating IS DISTINCT FROM NEW.rating THEN
     admin_notice:='Học viên đã đánh giá hỗ trợ';
     assignee:=NEW.owner_id;
   ELSIF NEW.owner_id IS NOT NULL AND OLD.owner_id IS DISTINCT FROM NEW.owner_id THEN
     admin_notice:='Bạn được phân công xử lý yêu cầu';
     assignee:=NEW.owner_id;
   END IF;
   IF OLD.status IS DISTINCT FROM NEW.status THEN
     student_notice:=CASE NEW.status WHEN 'resolved' THEN 'Yêu cầu đã được giải quyết. Hãy đánh giá hỗ trợ' WHEN 'working' THEN 'Yêu cầu đang được xử lý' ELSE 'Trạng thái yêu cầu đã thay đổi' END;
   END IF;
 END IF;
 FOR recipient IN SELECT u.id FROM users u JOIN user_roles r ON r.user_id=u.id WHERE r.role='admin' AND u.status='active' LOOP
   PERFORM pg_notify('lingostep_messages',recipient::text||':support');
   IF admin_notice IS NOT NULL AND (assignee IS NULL OR assignee=recipient) THEN
     INSERT INTO notifications(id,user_id,type,day_key,title,body,data,web_push)
     VALUES(gen_random_uuid(),recipient,'support_admin',gen_random_uuid()::text,admin_notice,'Yêu cầu #HT-'||t.id,jsonb_build_object('key',t.id::text),false);
   END IF;
 END LOOP;
 IF student_notice IS NOT NULL THEN
   PERFORM pg_notify('lingostep_messages',t.student_id::text||':support');
   INSERT INTO notifications(id,user_id,type,day_key,title,body,data,web_push)
   VALUES(gen_random_uuid(),t.student_id,'support',gen_random_uuid()::text,student_notice,'Yêu cầu #HT-'||t.id,jsonb_build_object('key',t.id::text),false);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER support_message_events AFTER INSERT ON "SupportMessage" FOR EACH ROW EXECUTE FUNCTION support_changes();
CREATE TRIGGER support_ticket_events AFTER UPDATE ON "SupportTicket" FOR EACH ROW EXECUTE FUNCTION support_changes();
