ALTER TABLE "EmailTemplate" ADD COLUMN event TEXT;
CREATE UNIQUE INDEX "EmailTemplate_event_key" ON "EmailTemplate"(event);
UPDATE "EmailTemplate" SET event=(ARRAY['enrollment','welcome','reset','payment','certificate','support'])[id] WHERE id BETWEEN 1 AND 6;
INSERT INTO "EmailTemplate"(event,name,category,subject,body,label) VALUES
('verify','Xác minh email','Tài khoản','Xác minh email LingoStep','Vui lòng xác nhận địa chỉ email của bạn.','Xác minh email'),
('alert','Cảnh báo và phục hồi','Hệ thống','[LingoStep] {tiêu đề}','{nội dung}','Xem giám sát'),
('contact','Phản hồi liên hệ','Liên hệ','[LingoStep] {tiêu đề}','{nội dung}','Liên hệ');
CREATE TABLE "MailAttempt"(id SERIAL PRIMARY KEY,event TEXT NOT NULL,uid TEXT,recipient TEXT NOT NULL,subject TEXT NOT NULL,body TEXT NOT NULL,state TEXT NOT NULL,created TIMESTAMPTZ(3) NOT NULL DEFAULT now(),claimed BOOLEAN NOT NULL DEFAULT false);
CREATE INDEX "MailAttempt_event_uid_id_idx" ON "MailAttempt"(event,uid,id);
CREATE TABLE "MailJob"(id SERIAL PRIMARY KEY,event TEXT NOT NULL,uid TEXT NOT NULL,recipient TEXT NOT NULL,course TEXT NOT NULL,amount INT NOT NULL);
CREATE FUNCTION queue_system_mail() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE kind TEXT:=TG_ARGV[0]; who UUID; title TEXT; price INT:=0;
BEGIN
 CASE kind
 WHEN 'welcome' THEN IF TG_OP='UPDATE' AND OLD.email_verified_at IS NOT NULL THEN RETURN NEW; END IF; who:=NEW.id;
 WHEN 'enrollment' THEN
 IF NEW.status<>'active' OR (TG_OP='UPDATE' AND OLD.status='active') THEN RETURN NEW; END IF;
 who:=NEW.user_id; SELECT c.title INTO title FROM courses c WHERE c.id=NEW.course_id;
 WHEN 'payment' THEN
 IF NEW.status<>'paid' OR (TG_OP='UPDATE' AND OLD.status='paid') THEN RETURN NEW; END IF;
 who:=NEW.user_id; title:=NEW.title; price:=NEW.amount;
 WHEN 'certificate' THEN
 IF NEW.status<>'issued' OR (TG_OP='UPDATE' AND OLD.status='issued') THEN RETURN NEW; END IF;
 SELECT e.user_id,c.title INTO who,title FROM enrollments e JOIN courses c ON c.id=e.course_id WHERE e.id=NEW.enrollment_id;
 WHEN 'support' THEN
 SELECT student_id INTO who FROM "SupportTicket" WHERE id=NEW.ticket_id;
 IF NEW.internal OR NEW.author_id IS NULL OR NEW.author_id=who THEN RETURN NEW; END IF;
 END CASE;
 INSERT INTO "MailJob"(event,uid,recipient,course,amount)
 SELECT kind,u.id::text,u.email,coalesce(title,''),price FROM users u WHERE u.id=who AND u.status='active' AND u.email_verified_at IS NOT NULL;
 RETURN NEW;
END $$;
CREATE TRIGGER welcome_mail AFTER INSERT OR UPDATE OF email_verified_at ON users FOR EACH ROW EXECUTE FUNCTION queue_system_mail('welcome');
CREATE TRIGGER enrollment_mail AFTER INSERT OR UPDATE OF status ON enrollments FOR EACH ROW EXECUTE FUNCTION queue_system_mail('enrollment');
CREATE TRIGGER payment_mail AFTER INSERT OR UPDATE OF status ON course_orders FOR EACH ROW EXECUTE FUNCTION queue_system_mail('payment');
CREATE TRIGGER credential_mail AFTER INSERT OR UPDATE OF status ON credentials FOR EACH ROW EXECUTE FUNCTION queue_system_mail('certificate');
CREATE TRIGGER support_mail AFTER INSERT ON "SupportMessage" FOR EACH ROW EXECUTE FUNCTION queue_system_mail('support');