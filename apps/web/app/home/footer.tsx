'use client';
import { SiteLogo, Social, useSite } from '../site';
import type { OpenPanel } from './catalog';
export function Footer({
  open,
  student = false,
}: {
  open: OpenPanel;
  student?: boolean;
}) {
  const d = useSite();
  return (
    <footer id="footer">
      <div className="wrap footgrid">
        <section>
          <a className="logo" href={d.url || '/#top'}>
            <SiteLogo />
          </a>
          <p>{d.slogan}</p>
          <p>{d.desc}</p>
          <Social site={d} />
          <button className="help" onClick={() => open('support')}>
            Liên hệ hỗ trợ ↗
          </button>
        </section>
        <section>
          <h3>Khám phá</h3>
          <a href="/courses">Khóa học</a>
          <a href="/tests">Thư viện đề thi</a>
          <button onClick={() => location.assign('/flashcards')}>
            Flashcard
          </button>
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
            <p>Email · {d.email || '—'}</p>
            <p>Điện thoại · {d.phone || '—'}</p>
            <p>Giờ hỗ trợ · {d.hours || '—'}</p>
            <p>{d.address}</p>
          </section>
        </div>
      </div>
      <div className="wrap base">
        <span>© 2026 {d.name} · Đồ án minh họa, chưa mở bán</span>
        <a href="/#top">Về đầu trang ↑</a>
      </div>
    </footer>
  );
}
