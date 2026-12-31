CREATE TABLE vouchers (
 id uuid PRIMARY KEY, code text NOT NULL UNIQUE,
 "courseId" uuid REFERENCES courses(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 percent boolean NOT NULL, value int NOT NULL CHECK(value>0 AND (NOT percent OR value<=100)),
 cap int NOT NULL CHECK(cap>=0), minimum int NOT NULL CHECK(minimum>=0),
 quota int NOT NULL, "perUser" int NOT NULL CHECK("perUser" BETWEEN 1 AND quota),
 start timestamptz(3) NOT NULL, "end" timestamptz(3) NOT NULL CHECK("end">start),
 paused boolean NOT NULL DEFAULT false
);
ALTER TABLE course_orders ADD COLUMN "voucherId" uuid REFERENCES vouchers(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 ADD COLUMN "voucherCode" text, ADD COLUMN discount int NOT NULL DEFAULT 0 CHECK(discount>=0);
CREATE INDEX "course_orders_voucherId_user_id_idx" ON course_orders("voucherId",user_id);
