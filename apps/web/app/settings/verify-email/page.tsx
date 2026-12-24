'use client';
import { useEffect, useState } from 'react';
import { request } from '../../student/client';
export default function Verify() {
  const [message, set] = useState('Đang xác minh email…');
  useEffect(() => {
    const token = new URLSearchParams(location.hash.slice(1)).get('token');
    if (!token) {
      set('Vui lòng mở liên kết trong email.');
      return;
    }
    history.replaceState(null, '', location.pathname);
    request('auth/verify-email', 'POST', { token })
      .then(() => set('Xác minh email thành công!'))
      .catch((e) => set(e.message));
  }, []);
  return (
    <main className="wrap section">
      <h2>{message}</h2>
      <a href="/">Về trang chủ →</a>
    </main>
  );
}
