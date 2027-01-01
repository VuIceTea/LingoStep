CREATE TABLE "EmailTemplate" (
 id SERIAL PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL, label TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0
);
INSERT INTO "EmailTemplate" (name,category,subject,body,label) VALUES
('Xác nhận ghi danh','Khóa học','Bạn đã ghi danh thành công!','Khóa học {khóa học} đã sẵn sàng. Bạn có thể bắt đầu bài học đầu tiên ngay hôm nay hoặc học bất cứ lúc nào trong mục Khóa học của tôi.','Vào học ngay'),
('Chào mừng học viên','Tài khoản','Chào mừng bạn đến với LingoStep!','Hãy đặt mục tiêu đầu tiên và chọn lộ trình tiếng Anh phù hợp với bạn.','Khám phá khóa học'),
('Đặt lại mật khẩu','Bảo mật','Yêu cầu đặt lại mật khẩu','Nếu bạn không gửi yêu cầu này, hãy bỏ qua email.','Đặt mật khẩu mới'),
('Thanh toán thành công','Thanh toán','LingoStep đã nhận thanh toán','Bạn đã thanh toán {học phí} cho khóa học {khóa học}.','Xem đơn hàng'),
('Cấp chứng chỉ','Khóa học','Chúc mừng bạn đã hoàn thành khóa học!','Bạn đã hoàn thành {khóa học}. Chứng chỉ của bạn đã sẵn sàng để tải về.','Xem chứng chỉ'),
('Phản hồi hỗ trợ','Hỗ trợ','Yêu cầu của bạn có phản hồi mới','Đội ngũ hỗ trợ đã trả lời câu hỏi của bạn.','Xem phản hồi');