-- Exercise the real triggers without retaining fixture data or sending push.
BEGIN;
DO $$
DECLARE
  student uuid:=gen_random_uuid(); other_user uuid:=gen_random_uuid();
  exam uuid:=gen_random_uuid(); course uuid:=gen_random_uuid();
  enrollment uuid:=gen_random_uuid(); test_id uuid:=gen_random_uuid();
  version_id uuid:=gen_random_uuid(); attempt_id uuid:=gen_random_uuid();
  cert uuid:=gen_random_uuid(); counts jsonb;
BEGIN
  INSERT INTO users(id,email,password_hash,display_name,status)
  SELECT u,u::text||'@example.invalid','fixture','Fixture','active' FROM unnest(ARRAY[student,other_user]) u;
  INSERT INTO exam_types(id,code,name,status) VALUES(exam,exam::text,'Demo','active');
  INSERT INTO courses(id,exam_type_id,owner_id,slug,title,description,status)
    VALUES(course,exam,student,course::text,'English','Demo','published');
  INSERT INTO enrollments(id,user_id,course_id,status) VALUES
    (enrollment,student,course,'active'),(gen_random_uuid(),other_user,course,'cancelled');
  UPDATE enrollments SET status='active' WHERE id=enrollment;
  INSERT INTO lessons(id,course_id,position,title,content_md) VALUES(gen_random_uuid(),course,1,'A','A');
  UPDATE courses SET status='draft' WHERE id=course;
  INSERT INTO lessons(id,course_id,position,title,content_md) VALUES(gen_random_uuid(),course,2,'B','B');
  IF (SELECT count(*) FROM notifications WHERE user_id=student AND type='course_update')<>1 THEN
    RAISE EXCEPTION 'Draft lesson visibility'; END IF;
  UPDATE courses SET status='published' WHERE id=course;
  UPDATE courses SET status='draft' WHERE id=course;
  UPDATE courses SET status='published' WHERE id=course;
  UPDATE exam_types SET status='inactive' WHERE id=exam;
  INSERT INTO lessons(id,course_id,position,title,content_md) VALUES(gen_random_uuid(),course,3,'C','C');
  UPDATE exam_types SET status='active' WHERE id=exam;
  UPDATE enrollments SET status='cancelled' WHERE id=enrollment;
  UPDATE enrollments SET status='active', enrolled_at=now()+interval '1 second' WHERE id=enrollment;
  INSERT INTO tests(id,exam_type_id,owner_id,slug,title) VALUES(test_id,exam,student,test_id::text,'Demo');
  INSERT INTO test_versions(id,test_id,version_no,status,title_snapshot,duration_seconds,scoring_config)
    VALUES(version_id,test_id,1,'published','Test',60,'{}');
  INSERT INTO attempts(id,user_id,test_version_id,client_request_id,mode,status,started_at,revision)
    VALUES(attempt_id,student,version_id,attempt_id::text,'exam','in_progress',now(),0);
  UPDATE attempts SET status='submitted',submitted_at=now() WHERE id=attempt_id;
  UPDATE attempts SET status='pending_review' WHERE id=attempt_id;
  UPDATE attempts SET status='graded',graded_at=now() WHERE id=attempt_id;
  UPDATE attempts SET status='graded' WHERE id=attempt_id;
  INSERT INTO credentials(id,enrollment_id,public_code,status,signed_payload,content_hash,signing_key_id)
    VALUES(cert,enrollment,cert::text,'pending_anchor','fixture',cert::text::bytea,'fixture');
  UPDATE credentials SET status='anchored' WHERE id=cert;
  UPDATE credentials SET status='revoked',revoked_at=now(),revoked_by_id=other_user WHERE id=cert;
  UPDATE credentials SET status='revoked' WHERE id=cert;
  SELECT jsonb_object_agg(type,n) INTO counts FROM
    (SELECT type,count(*) n FROM notifications WHERE user_id=student GROUP BY type) t;
  IF counts IS DISTINCT FROM '{"course_enrolled":2,"course_update":3,"test_submitted":1,"test_result":1,"credential_issued":1,"credential_revoked":1}'::jsonb
    OR EXISTS(SELECT FROM notifications WHERE user_id=other_user) THEN
    RAISE EXCEPTION 'Wrong audience or event counts: %',counts;
  END IF;
END $$;
ROLLBACK;
