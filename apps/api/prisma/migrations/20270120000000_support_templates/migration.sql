CREATE TABLE "SupportTemplate" (
 id SERIAL PRIMARY KEY, title TEXT NOT NULL, topic TEXT NOT NULL, body TEXT NOT NULL,
 uses INTEGER NOT NULL DEFAULT 0, revision INTEGER NOT NULL DEFAULT 0
);
INSERT INTO "SupportTemplate" (title,topic,body) VALUES
 ('Tiếp nhận yêu cầu','Khác','Mình đã nhận được yêu cầu của bạn và sẽ kiểm tra ngay.'),
 ('Kiểm tra giao dịch VNPay','Thanh toán','Chào {tên}, bạn vui lòng gửi mã đơn hàng để mình kiểm tra nhé. Không cần cung cấp thông tin thẻ hoặc mã OTP.'),
 ('Hướng dẫn truy cập khóa học','Khóa học','Bạn mở lại mục Khóa học của tôi và kiểm tra giúp mình xem đã truy cập được chưa nhé.');
ALTER TABLE "SupportTicket" ADD COLUMN resolved_at TIMESTAMP(3), ADD COLUMN resolved_by UUID;
CREATE INDEX "SupportTicket_resolved_at_idx" ON "SupportTicket"(resolved_at);
