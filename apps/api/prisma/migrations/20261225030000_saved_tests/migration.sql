CREATE TABLE "saved_tests" (
 "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "test_id" UUID NOT NULL REFERENCES "tests"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY ("user_id","test_id")
);
CREATE INDEX "saved_tests_test_id_idx" ON "saved_tests"("test_id");
