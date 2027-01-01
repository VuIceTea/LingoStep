# Xác thực hai lớp cho Admin

Trước khi khởi động API, cấu hình MFA_KEY trong apps/api/.env với 32 byte ngẫu nhiên dạng hex (64 ký tự). Tạo một lần bằng Node:

    node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"

Dùng chung khóa cho các bản sao API. Sao lưu khóa riêng khỏi PostgreSQL. Không thay khóa khi còn tài khoản đang bật 2FA vì khóa này dùng giải mã dữ liệu TOTP. Đồng bộ giờ máy chủ và điện thoại.

Vào /admin/sessions, chọn Thiết lập 2FA và nhập mật khẩu tài khoản. Quét QR trong Google Authenticator, nhập mã mới rồi lưu riêng 10 mã khôi phục. Khi bật, các phiên khác bị thu hồi. Mỗi mã khôi phục chỉ dùng một lần. Có thể tạo bộ mới hoặc tắt bằng mật khẩu và mã còn hiệu lực. Nếu mất điện thoại, đăng nhập bằng mã khôi phục rồi dùng một mã khác cùng mật khẩu để tắt và thiết lập lại.

Phiên xác minh có hiệu lực 5 phút. Sau 5 lần nhập sai trong một cửa sổ 5 phút, chờ hết cửa sổ để thử lại. Mã vừa dùng để kích hoạt không thể dùng lại để đăng nhập.

## Chính sách theo vai trò

Tại /admin/sessions, Admin có quyền phân quyền xác nhận mật khẩu để áp dụng chính sách. Mặc định danh sách vai trò bắt buộc rỗng. Chọn bất kỳ vai trò nào của tài khoản sẽ yêu cầu 2FA. Phiên chưa thiết lập bị thu hồi khi lưu. Hủy yêu cầu không tự gỡ 2FA đã bật.

Chuông Admin và danh sách email đăng ký cảnh báo hệ thống nhận thông báo cho Admin và các vai trò bắt buộc. Trình duyệt, hệ điều hành và IP so với lịch sử đăng nhập 30 ngày chỉ là dấu hiệu thay đổi. Địa chỉ có thể là IP proxy. Ngưỡng mặc định là 5 lần sai trong 10 phút cho mỗi tài khoản, có thể chỉnh từ 3 đến 20. Đây là ngưỡng cảnh báo độc lập với giới hạn xác minh OTP.

## Thiết bị tin cậy

Ở bước xác minh Google Authenticator, người dùng có thể ghi nhớ trình duyệt trong 30 ngày cố định. Mỗi hồ sơ trình duyệt lưu một cookie HttpOnly ls_trusted cho tài khoản được ghi nhớ gần nhất. Đăng xuất thông thường giữ cookie. Thiết bị mới, trình duyệt khác, cookie bị xóa, hết hạn hoặc bị thu hồi đều phải xác minh lại nếu tài khoản sử dụng 2FA. Hệ thống vẫn kiểm tra mật khẩu hoặc đăng nhập mạng xã hội, trạng thái khóa tài khoản và IP bị chặn.

Quản lý thiết bị cá nhân tại /settings?tab=1 hoặc /admin/sessions. Thu hồi quyền tin cậy có hiệu lực với lần đăng nhập tiếp theo. Để ngắt truy cập ngay trên máy đã mất, hãy thu hồi cả phiên đăng nhập tương ứng. Đổi hoặc đặt lại mật khẩu, dùng hoặc tạo lại mã khôi phục, tắt 2FA và gọi API đăng xuất toàn bộ sẽ xóa quyền tin cậy. Không ghi log cookie hoặc header x-lingostep-device.
