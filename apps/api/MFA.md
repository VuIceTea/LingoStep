# Xác thực hai lớp cho Admin

Trước khi khởi động API, cấu hình MFA_KEY trong apps/api/.env với 32 byte ngẫu nhiên dạng hex (64 ký tự). Tạo một lần bằng Node:

    node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"

Dùng chung khóa cho các bản sao API. Sao lưu khóa riêng khỏi PostgreSQL. Không thay khóa khi còn tài khoản đang bật 2FA vì khóa này dùng giải mã dữ liệu TOTP. Đồng bộ giờ máy chủ và điện thoại.

Vào /admin/sessions, chọn Thiết lập 2FA và nhập mật khẩu tài khoản. Quét QR trong Google Authenticator, nhập mã mới rồi lưu riêng 10 mã khôi phục. Khi bật, các phiên khác bị thu hồi. Mỗi mã khôi phục chỉ dùng một lần. Có thể tạo bộ mới hoặc tắt bằng mật khẩu và mã còn hiệu lực. Nếu mất điện thoại, đăng nhập bằng mã khôi phục rồi dùng một mã khác cùng mật khẩu để tắt và thiết lập lại.

Phiên xác minh có hiệu lực 5 phút. Sau 5 lần nhập sai trong một cửa sổ 5 phút, chờ hết cửa sổ để thử lại. Mã vừa dùng để kích hoạt không thể dùng lại để đăng nhập.
