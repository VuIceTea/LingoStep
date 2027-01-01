ALTER TABLE "ContactReply" ADD COLUMN subject TEXT, ADD COLUMN rendered TEXT;
CREATE OR REPLACE FUNCTION queue_system_mail() RETURNS trigger LANGUAGE plpgsql AS $$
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
 IF NEW.status<>'anchored' OR (TG_OP='UPDATE' AND OLD.status='anchored') THEN RETURN NEW; END IF;
 SELECT e.user_id,c.title INTO who,title FROM enrollments e JOIN courses c ON c.id=e.course_id WHERE e.id=NEW.enrollment_id;
 WHEN 'support' THEN
 SELECT student_id INTO who FROM "SupportTicket" WHERE id=NEW.ticket_id;
 IF NEW.internal OR NEW.author_id IS NULL OR NEW.author_id=who THEN RETURN NEW; END IF;
 END CASE;
 INSERT INTO "MailJob"(event,uid,recipient,course,amount)
 SELECT kind,u.id::text,u.email,coalesce(title,''),price FROM users u WHERE u.id=who AND u.status='active' AND u.email_verified_at IS NOT NULL;
 RETURN NEW;
END $$;
