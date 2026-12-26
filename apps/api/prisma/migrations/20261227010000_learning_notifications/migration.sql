BEGIN;
-- Existing lessons must not be announced when a course is republished.
ALTER TABLE lessons ADD COLUMN announcement_pending boolean NOT NULL DEFAULT false;

-- day_key is the per-user deduplication key. Daily reminders use a date,
-- event notifications use the stable id of the business event.
CREATE FUNCTION notify_enrollment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'active' AND (TG_OP = 'INSERT' OR OLD.status = 'cancelled') THEN
    INSERT INTO notifications (id,user_id,type,day_key,title,body,data)
    SELECT gen_random_uuid(), NEW.user_id, 'course_enrolled',
      NEW.id::text || ':' || extract(epoch FROM NEW.enrolled_at)::text,
      'Ghi danh khóa học thành công', 'Bạn đã ghi danh khóa ' || title || '.',
      jsonb_build_object('course_id',NEW.course_id,'enrollment_id',NEW.id)
    FROM courses WHERE id = NEW.course_id
    ON CONFLICT (user_id,type,day_key) DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER on_enrollment_notice AFTER INSERT OR UPDATE OF status ON enrollments
FOR EACH ROW EXECUTE FUNCTION notify_enrollment();

CREATE FUNCTION announce_lesson(lesson_row lessons, course_title text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO notifications (id,user_id,type,day_key,title,body,data)
  SELECT gen_random_uuid(), e.user_id, 'course_update', lesson_row.id::text,
    'Bài học mới trong khóa ' || course_title,
    'Bài ' || lesson_row.position || ' · ' || lesson_row.title,
    jsonb_build_object('course_id',e.course_id,'lesson_id',lesson_row.id)
  FROM enrollments e
  WHERE e.course_id=lesson_row.course_id AND e.status IN ('active','completed')
  ON CONFLICT (user_id,type,day_key) DO NOTHING;
$$;

CREATE FUNCTION notify_new_lesson() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE course_title text;
BEGIN
  SELECT CASE WHEN c.status='published' AND t.status='active' THEN c.title END INTO course_title FROM courses c JOIN exam_types t ON t.id=c.exam_type_id
  WHERE c.id=NEW.course_id
  FOR SHARE OF c,t;
  IF course_title IS NOT NULL THEN
    PERFORM announce_lesson(NEW,course_title);
  ELSE
    UPDATE lessons SET announcement_pending=true WHERE id=NEW.id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER on_lesson_notice AFTER INSERT ON lessons
FOR EACH ROW EXECUTE FUNCTION notify_new_lesson();

CREATE FUNCTION release_lesson_notices() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE pending lessons; course_filter uuid; exam_filter uuid;
BEGIN
  IF TG_TABLE_NAME='courses' THEN course_filter:=NEW.id;
  ELSE exam_filter:=NEW.id; END IF;
  FOR pending IN
    UPDATE lessons l SET announcement_pending=false
    FROM courses c JOIN exam_types t ON t.id=c.exam_type_id
    WHERE l.course_id=c.id AND l.announcement_pending
      AND c.status='published' AND t.status='active'
      AND (course_filter IS NULL OR c.id=course_filter)
      AND (exam_filter IS NULL OR t.id=exam_filter)
    RETURNING l.*
  LOOP
    PERFORM announce_lesson(pending,(SELECT title FROM courses WHERE id=pending.course_id));
  END LOOP;
  RETURN NEW;
END $$;
CREATE TRIGGER on_course_publication AFTER UPDATE OF status ON courses
FOR EACH ROW WHEN (NEW.status='published' AND OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION release_lesson_notices();
CREATE TRIGGER on_exam_activation AFTER UPDATE OF status ON exam_types
FOR EACH ROW WHEN (NEW.status='active' AND OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION release_lesson_notices();

-- Both automatic grading and teacher review finish through attempts.status.
CREATE FUNCTION notify_attempt() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IN ('graded','pending_review') AND (TG_OP='INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
    INSERT INTO notifications (id,user_id,type,day_key,title,body,data)
    SELECT gen_random_uuid(), NEW.user_id,
      CASE WHEN NEW.status='graded' THEN 'test_result' ELSE 'test_submitted' END,
      NEW.id::text,
      CASE WHEN NEW.status='graded' THEN 'Đã có kết quả ' ELSE 'Đã nộp bài ' END || title_snapshot,
      CASE WHEN NEW.status='graded' THEN 'Xem kết quả và lời giải chi tiết.'
        ELSE 'Bài thi đang chờ giáo viên chấm điểm.' END,
      jsonb_build_object('attempt_id',NEW.id)
    FROM test_versions WHERE id=NEW.test_version_id
    ON CONFLICT (user_id,type,day_key) DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER on_attempt_notice AFTER INSERT OR UPDATE OF status ON attempts
FOR EACH ROW EXECUTE FUNCTION notify_attempt();

CREATE FUNCTION notify_credential() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' OR (NEW.status='revoked' AND OLD.status IS DISTINCT FROM NEW.status) THEN
    INSERT INTO notifications (id,user_id,type,day_key,title,body,data)
    SELECT gen_random_uuid(),e.user_id,
      CASE WHEN NEW.status='revoked' THEN 'credential_revoked' ELSE 'credential_issued' END,
      NEW.id::text,
      CASE WHEN NEW.status='revoked' THEN 'Chứng chỉ đã bị thu hồi' ELSE 'Bạn đã được cấp chứng chỉ' END,
      'Khóa học: ' || c.title || '. Xem chi tiết trong Chứng chỉ của tôi.',
      jsonb_build_object('credential_id',NEW.id,'course_id',c.id)
    FROM enrollments e JOIN courses c ON c.id=e.course_id WHERE e.id=NEW.enrollment_id
    ON CONFLICT (user_id,type,day_key) DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER on_credential_notice AFTER INSERT OR UPDATE OF status ON credentials
FOR EACH ROW EXECUTE FUNCTION notify_credential();
COMMIT;
