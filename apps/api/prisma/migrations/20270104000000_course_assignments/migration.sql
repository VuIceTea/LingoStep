BEGIN;
CREATE TABLE course_assignments(
 course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE ON UPDATE CASCADE,
 teacher_id uuid NOT NULL, role text NOT NULL DEFAULT 'teacher' CHECK(role='teacher'),
 duty text NOT NULL CHECK(duty IN ('lead','co','assistant')), rights text[] NOT NULL,
 revision uuid NOT NULL, PRIMARY KEY(course_id,teacher_id),
 FOREIGN KEY(teacher_id,role) REFERENCES user_roles(user_id,role) ON DELETE CASCADE ON UPDATE CASCADE);
CREATE INDEX course_assignments_teacher_id_idx ON course_assignments(teacher_id);
CREATE UNIQUE INDEX course_assignment_lead ON course_assignments(course_id) WHERE duty='lead';
CREATE TABLE assignment_events(id serial PRIMARY KEY,actor text NOT NULL, actor_id uuid NOT NULL,course text NOT NULL,course_id uuid NOT NULL,teacher text NOT NULL,teacher_id uuid NOT NULL, action text NOT NULL,detail jsonb NOT NULL,created_at timestamptz(3) NOT NULL DEFAULT now());
COMMIT;