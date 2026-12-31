CREATE TABLE course_orders (
 id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON UPDATE CASCADE,
 course_id uuid NOT NULL REFERENCES courses(id) ON UPDATE CASCADE,
 title text NOT NULL, amount integer NOT NULL CHECK(amount>0), method text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','failed','partial','refunded')),
 refunded integer NOT NULL DEFAULT 0 CHECK(refunded BETWEEN 0 AND amount),
 created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, actor_id uuid NOT NULL
);
CREATE INDEX course_orders_created_at_idx ON course_orders(created_at);
CREATE TABLE order_transactions (
 id uuid PRIMARY KEY, order_id uuid NOT NULL REFERENCES course_orders(id) ON UPDATE CASCADE,
 reference text NOT NULL UNIQUE, kind text NOT NULL CHECK(kind IN ('paid','failed','refund')),
 amount integer NOT NULL CHECK(amount>0), reason text NOT NULL,actor_id uuid NOT NULL,
 created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX order_transactions_order_id_idx ON order_transactions(order_id);
CREATE INDEX order_transactions_created_at_idx ON order_transactions(created_at);
