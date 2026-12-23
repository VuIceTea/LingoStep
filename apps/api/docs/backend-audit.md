# Bài 12.5 – Rà soát backend

## Những gì đã kiểm tra

- Build NestJS và sinh Prisma Client.
- Unit test và e2e bằng Vitest.
- HTTP thực trên database PostgreSQL tạm với đăng ký, đăng nhập, làm mới token, đăng xuất, phân quyền, CORS và giới hạn tần suất.
- Luồng cấp, neo, xác minh và thu hồi trên Anvil với database tạm.
- Migration khóa phiên đã áp dụng vào PostgreSQL local.

## Thay đổi

API dùng Helmet cho header bảo mật. CORS nhận danh sách origin qua `WEB_ALLOWED_ORIGINS`. Khi không cấu hình, môi trường phát triển cho phép các origin localhost trong cấu hình. Production không tự cho phép origin nào.

Throttler giới hạn theo IP và đường dẫn trong từng tiến trình. Đăng ký và đăng nhập có giới hạn 10 yêu cầu mỗi phút. Các route còn lại dùng giới hạn mặc định 120 yêu cầu mỗi phút, trừ các route có cấu hình riêng.

Access token chứa khóa phiên. API kiểm tra phiên còn hoạt động khi xác thực. Đăng xuất hoặc đăng xuất tất cả sẽ vô hiệu hóa access token của phiên tương ứng ngay. Người dùng có token từ trước migration cần đăng nhập lại.

## Các việc còn lại

- Xác minh địa chỉ email chưa có luồng gửi email và xác nhận. Trường `email_verified_at` hiện chỉ được đọc.
- Cần cấu hình `WEB_ALLOWED_ORIGINS` cho website thật. Dùng HTTPS ở lớp triển khai và cấu hình proxy theo hạ tầng.
- Giới hạn tần suất hiện lưu trong bộ nhớ từng tiến trình. Khi chạy nhiều API instance, cần kho dùng chung và cấu hình proxy tin cậy.
- Swagger làm tắt CSP khi bật để giao diện tài liệu hoạt động. Tắt `SWAGGER_ENABLED` ở môi trường công khai hoặc bảo vệ tài liệu và cấu hình CSP riêng.
- Cần kiểm tra quy trình sao lưu và phục hồi PostgreSQL trước khi triển khai thật.
- `npm audit --omit=dev` báo 4 mục mức cao trong cây phụ thuộc Prisma. Các cảnh báo liên quan `mysql2` và `effect`. Dự án dùng PostgreSQL. Prisma vẫn ghim các phiên bản này. Theo dõi bản vá tương thích và chạy lại audit khi nâng cấp.

## Chạy lại

Từ `apps/api` chạy `npm run build`, `npm test`, `npm run test:e2e`, `npm run security:smoke` và `npm run chain:smoke`. Hai lệnh smoke cần PostgreSQL local và quyền tạo database tạm. Lệnh blockchain cần binary Anvil được cài cùng npm.
