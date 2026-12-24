'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import '../account/account.css';
export default function Reset() {
  const [message, setMessage] = useState(''),
    [pending, setPending] = useState(false);
  const token = useRef('');
  useEffect(() => {
    if (location.hash) {
      token.current =
        new URLSearchParams(location.hash.slice(1)).get('token') || '';
      history.replaceState(null, '', location.pathname);
    }
  }, []);
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = new FormData(e.currentTarget).get('password');
    setPending(true);
    try {
      const r = await fetch('/api/auth/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token.current, password }),
      });
      if (r.ok) {
        location.replace('/login?reset=1');
        return;
      }
      setMessage(
        r.status === 400
          ? 'Liên kết không hợp lệ hoặc đã hết hạn.'
          : 'Vui lòng thử lại sau.',
      );
    } catch {
      setMessage('Không kết nối được máy chủ.');
    }
    setPending(false);
  }
  return (
    <main
      className="authCenter"
      style={{ minHeight: '100svh', padding: '24px' }}
    >
      <form id="account" onSubmit={send}>
        <h1 id="welcome">Đặt lại mật khẩu</h1>
        <p id="lead">Tạo mật khẩu mới cho LingoStep.</p>
        <div className="field">
          <label htmlFor="new">Mật khẩu mới</label>
          <div>
            <input
              id="new"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              name="password"
              placeholder="Ít nhất 8 ký tự"
              required
            />
          </div>
        </div>
        <p role="alert" id="warning">
          {message}
        </p>
        <button
          className="cta"
          style={{ marginTop: 24 }}
          id="submitAuth"
          disabled={pending}
        >
          Lưu mật khẩu
        </button>
        <p className="switch">
          <a href="/login">Về đăng nhập</a>
        </p>
      </form>
    </main>
  );
}
