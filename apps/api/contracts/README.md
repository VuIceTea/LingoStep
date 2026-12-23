# Blockchain local cho LingoStep

## Chạy trên máy

Từ thư mục `apps/api`, mở hai terminal.

1. Chạy `npm run chain:local` để mở Anvil tại 127.0.0.1:8545.
2. Chạy `npm run chain:deploy` để biên dịch và triển khai hợp đồng. Lệnh lưu cấu hình vào `.env` và tái sử dụng hợp đồng đã cấu hình nếu còn tồn tại.
3. Chạy `npm run start:dev` để mở API. Worker sẽ xử lý các giấy xác nhận đang chờ neo.

Anvil lưu trạng thái vào `.local-chain/state.json`. Thư mục này và `.env` được Git bỏ qua. Hãy giữ cả hai khi tiếp tục dùng cùng dữ liệu PostgreSQL. Khóa Anvil trong bộ công cụ này là khóa thử nghiệm công khai, chỉ dùng trên máy local.

## Kiểm tra toàn bộ luồng

Chạy `npm run chain:smoke` từ `apps/api`. Lệnh tự mở Anvil trên cổng tạm, tạo một database PostgreSQL có tên ngẫu nhiên, áp dụng migration rồi kiểm tra cấp, neo, xác minh và thu hồi. Database thử nghiệm và tiến trình Anvil tạm được dọn khi kết thúc. Tài khoản PostgreSQL cần quyền tạo database. Lệnh chỉ chấp nhận database local có tên `lingostep` làm điểm kết nối.

## API

- `GET /api/v1/credentials/verify/:code` trả về `signature_valid`, `chain_status` và `valid`.
- `POST /api/v1/admin/credentials/:id/revoke` yêu cầu tài khoản ADMIN và JSON `{"reason":"Incorrect completion record"}`.

Thu hồi có hiệu lực trong database ngay. Worker gửi giao dịch thu hồi nếu giấy xác nhận đã có địa chỉ hợp đồng. Có thể xem trạng thái trong bảng `credential_jobs`.

Hợp đồng chỉ lưu hash SHA-256. Thông tin học viên nằm trong PostgreSQL. Nếu xóa trạng thái Anvil hoặc đổi hợp đồng, các giấy xác nhận cũ có thể không còn xác minh được. Cấu hình trong thư mục này dành cho đồ án local.
