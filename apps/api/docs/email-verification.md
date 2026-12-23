# Xác minh email

Người dùng đăng nhập và yêu cầu gửi liên kết trong Settings. Liên kết có token dùng một lần, hết hạn sau 30 phút. Backend chỉ lưu hash của token. Mỗi tài khoản có thể yêu cầu gửi lại sau 60 giây.

## Thử ở môi trường local

1. Chạy API bằng `npm run start:dev` trong `apps/api`.
2. Đăng nhập qua `POST /api/v1/auth/login` và lấy accessToken.
3. Gọi `POST /api/v1/me/email-verification` với header `Authorization: Bearer <accessToken>`.
4. Mở file .eml mới trong `.local-mail`. Phần sau `#token=` của liên kết là token.
5. Gọi `POST /api/v1/auth/verify-email` với JSON `{"token":"<token>"}`.
6. Gọi `GET /api/v1/me` để kiểm tra thời điểm xác minh.

Hiện trang web xử lý liên kết chưa được triển khai. Sau này trang Settings đọc token trong URL fragment và gửi đến API xác nhận. Không ghi token vào log hoặc gửi qua query string.

## Cấu hình

`MAIL_TRANSPORT=file` lưu thư vào `MAIL_DIRECTORY` trên máy local. Thư chứa token nên thư mục này được bỏ qua bởi Git. Khi triển khai thật, dùng `MAIL_TRANSPORT=smtp`, cấu hình `SMTP_URL`, `MAIL_FROM` và URL HTTPS cho `WEB_EMAIL_VERIFY_URL`. Chế độ production từ chối file transport và mặc định tắt gửi thư khi chưa cấu hình.

Chạy `npm run email:smoke` để kiểm tra bằng database tạm trên PostgreSQL local. Lệnh này cần quyền tạo và xóa database thử nghiệm.
