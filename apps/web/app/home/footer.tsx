import type { OpenPanel } from './catalog';
export function Footer({
  open,
  student = false,
}: {
  open: OpenPanel;
  student?: boolean;
}) {
  return (
    <footer id="footer">
      <div className="wrap footgrid">
        <section>
          <a className="logo" href="/#top">
            <svg viewBox="0 0 52 48" aria-hidden="true">
              <path
                d="M4 23Q0 0 6 3L19 10Q26 8 33 10L46 3Q52 0 48 23Q55 38 26 46Q-3 37 4 23"
                fill="#fa742a"
              />
              <path fill="#ffba77" d="M7 9 10 20 16 14M45 9 42 20 36 14" />
              <path
                fill="#fff7e6"
                d="M4 26Q14 19 26 32Q38 19 48 26Q47 39 26 44Q5 39 4 26"
              />
              <g fill="#17372f">
                <ellipse cx="16" cy="25" rx="2.6" ry="3.3" />
                <ellipse cx="36" cy="25" rx="2.6" ry="3.3" />
                <path d="M21 33Q26 30 31 33Q26 41 21 33" />
              </g>
            </svg>
            <span>
              Lingo<span>Step</span>
            </span>
          </a>
          <p>Học tiếng Anh, luyện thi IELTS và TOEIC theo nhịp của bạn.</p>
          <button className="help" onClick={() => open('support')}>
            Liên hệ hỗ trợ ↗
          </button>
        </section>
        <section>
          <h3>Khám phá</h3>
          <a href="/#courses">Khóa học</a>
          {student ? (
            <button onClick={() => open('exam')}>Thư viện đề thi</button>
          ) : (
            <a href="#tests">Thư viện đề thi</a>
          )}
          <button onClick={() => open('flash')}>Flashcard</button>
          <button onClick={() => open('verify')}>Tra cứu giấy xác nhận</button>
        </section>
        <section>
          <h3>Hỗ trợ học viên</h3>
          <button onClick={() => open('about')}>Về LingoStep</button>
          <button onClick={() => open('guide')}>Hướng dẫn học</button>
          <button onClick={() => open('support')}>Liên hệ và khiếu nại</button>
          <button onClick={() => open('ranking')}>Cách sắp xếp nội dung</button>
        </section>
        <section>
          <h3>Chính sách</h3>
          <button onClick={() => open('terms')}>Điều khoản sử dụng</button>
          <button onClick={() => open('service')}>Cung cấp dịch vụ</button>
          <button onClick={() => open('pay')}>Học phí và thanh toán</button>
          <button onClick={() => open('refund')}>Chấm dứt và hoàn tiền</button>
          <button onClick={() => open('privacy')}>
            Bảo vệ dữ liệu cá nhân
          </button>
        </section>
      </div>
      <div className="legal">
        <div className="wrap company">
          <section>
            <h3>Thông tin chủ quản</h3>
            <p>Tên pháp lý · [Tên đơn vị chủ quản]</p>
            <p>Trụ sở · [Địa chỉ đăng ký đầy đủ]</p>
            <p>Đại diện theo pháp luật · [Họ và tên]</p>
          </section>
          <section>
            <h3>Đăng ký doanh nghiệp</h3>
            <p>Mã số thuế · [Mã số thuế]</p>
            <p>GCN đăng ký doanh nghiệp · [Số giấy]</p>
            <p>Cấp ngày [Ngày cấp] tại [Cơ quan cấp]</p>
          </section>
          <section>
            <h3>Tiếp nhận yêu cầu</h3>
            <p>Email · [Email hỗ trợ]</p>
            <p>Điện thoại · [Số liên hệ]</p>
            <p>Giờ hỗ trợ · [Ngày và khung giờ]</p>
          </section>
        </div>
      </div>
      <div className="wrap base">
        <span>© 2026 LingoStep · Đồ án minh họa, chưa mở bán</span>
        <a href="/#top">Về đầu trang ↑</a>
      </div>
    </footer>
  );
}
