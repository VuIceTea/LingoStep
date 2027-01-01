'use client';
import { useState, useEffect } from 'react';
import { policies } from './policies';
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
  const [links, setLinks] = useState<
    { id: string; slug: string; title: string }[] | null
  >(null);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch('/api/content-pages', { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then(setLinks)
      .catch(() => {});
    return () => ctrl.abort();
  }, []);
  const help = ['about', 'guide', 'support', 'ranking'],
    rules = ['terms', 'service', 'pay', 'refund', 'privacy'];
  function group(keys: string[]) {
    const ids =
      keys === help
        ? [
            ...keys,
            ...(links ?? [])
              .map((x) => x.id)
              .filter((id) => !rules.includes(id) && !help.includes(id)),
          ]
        : keys;
    return ids.map((id) => {
      if (!links)
        return (
          <button key={id} onClick={() => open(id)}>
            {policies[id as keyof typeof policies].title}
          </button>
        );
      const page = links.find((x) => x.id === id);
      return (
        page && (
          <a
            key={id}
            style={{ overflowWrap: 'anywhere' }}
            href={'/trang/' + page.slug}
          >
            {page.title}
          </a>
        )
      );
    });
  }
  const support = links?.find((x) => x.id === 'support');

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
          <button
            className="help"
            onClick={() =>
              support
                ? location.assign('/trang/' + support.slug)
                : open('support')
            }
          >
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
          <a href="/support">Yêu cầu hỗ trợ</a>
          <a href="/contact">Liên hệ và góp ý</a>
          <a href="/faq">Câu hỏi thường gặp</a>
          {group(help)}
        </section>
        <section>
          <h3>Chính sách</h3>
          {group(rules)}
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
