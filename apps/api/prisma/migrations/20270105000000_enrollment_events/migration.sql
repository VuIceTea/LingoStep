CREATE TABLE enrollment_events (
 id serial PRIMARY KEY, enrollment_id uuid NOT NULL, actor_id uuid NOT NULL,
 actor text NOT NULL, course text NOT NULL, student text NOT NULL,
 action text NOT NULL CHECK (action IN ('enroll','restore','cancel')),
 created_at timestamptz(3) NOT NULL DEFAULT now()
);