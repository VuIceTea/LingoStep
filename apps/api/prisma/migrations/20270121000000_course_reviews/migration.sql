CREATE TABLE "CourseReview" (
 id SERIAL PRIMARY KEY,
 enrollment_id UUID NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE ON UPDATE CASCADE,
 stars INTEGER NOT NULL CHECK(stars BETWEEN 1 AND 5),
 body TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','visible','hidden')),
 reply TEXT,
 revision INTEGER NOT NULL DEFAULT 0,
 created TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "CourseReview_enrollment_id_key" ON "CourseReview"(enrollment_id);
CREATE INDEX "CourseReview_status_created_idx" ON "CourseReview"(status,created);
