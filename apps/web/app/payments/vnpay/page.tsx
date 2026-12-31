'use client';
import { useEffect, useState } from 'react';
import { request } from '../../student/client';
type Result = {
  status: string;
  amount: number;
  title: string;
  course: { slug: string };
};
export default function Return() {
  const [data, set] = useState<Result>(),
    [note, msg] = useState('Đang kiểm tra kết quả thanh toán…');
  useEffect(() => {
    const ref = new URLSearchParams(location.search).get('vnp_TxnRef') || '';
    if (!/^[a-f0-9]{32}$/.test(ref)) {
      msg('Mã đơn hàng không hợp lệ.');
      return;
    }
    const id = ref.replace(
      /^(.{8})(.{4})(.{4})(.{4})(.{12})$/,
      '$1-$2-$3-$4-$5',
    );
    let done = false,
      count = 0,
      timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const r = await request<Result>('payments/vnpay/orders/' + id);
        if (done) return;
        set(r);
        if (r.status === 'pending' && count++ < 15) {
          timer = setTimeout(poll, 3000);
          return;
        }
        msg(
          r.status === 'paid'
            ? 'Thanh toán thành công. Bạn đã được ghi danh.'
            : r.status === 'pending'
              ? 'Đang chờ VNPay xác nhận. Hãy kiểm tra lại trước khi thanh toán tiếp.'
              : r.status === 'expired'
                ? 'Đơn đã hết hạn.'
                : 'Thanh toán không thành công.',
        );
      } catch {
        if (!done) msg('Không thể kiểm tra giao dịch. Vui lòng thử lại.');
      }
    }
    void poll();
    return () => {
      done = true;
      clearTimeout(timer);
    };
  }, []);
  return (
    <main
      style={{
        padding: '12vh 16px',
        background: '#f4f8f6',
        minHeight: '100vh',
      }}
    >
      <section
        style={{
          margin: 'auto',
          maxWidth: 540,
          padding: 32,
          borderRadius: 24,
          background: 'white',
          boxShadow: '0 8px 36px #15423510',
        }}
      >
        <b style={{ color: '#008568' }}>LingoStep · VNPay Sandbox</b>
        <h2 role="status" style={{ margin: '24px 0' }}>
          {note}
        </h2>
        {data && (
          <p>
            {data.title} ·{' '}
            <b style={{ color: '#bf253e' }}>
              {data.amount.toLocaleString('vi-VN')} ₫
            </b>
          </p>
        )}
        <p style={{ margin: '20px 0' }}>
          Giao dịch thử nghiệm, không thu tiền thật.
        </p>
        <a
          style={{ color: '#00725b', fontWeight: 700 }}
          href={
            data
              ? '/courses/' + encodeURIComponent(data.course.slug)
              : '/courses'
          }
        >
          Về khóa học →
        </a>
      </section>
    </main>
  );
}
