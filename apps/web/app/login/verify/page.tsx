'use client';
import { useState } from 'react';
import '../../admin/sessions/mfa.css';
export default function Verify() {
  const [error, set] = useState(''),
    [busy, wait] = useState(false),
    [backup, toggle] = useState(false);
  return (
    <main className="verify35">
      <form
        className="mfa35"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          wait(true);
          set('');
          try {
            const r = await fetch('/api/auth/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                code: new FormData(e.currentTarget).get('code'),
              }),
            });
            if (r.ok) {
              location.replace('/admin');
              return;
            }
            set(
              r.status === 410
                ? 'Phiên xác minh đã hết hạn. Hãy đăng nhập lại.'
                : 'Mã không đúng, đã dùng hoặc đã hết hạn. Sau 5 lần sai, hãy đợi 5 phút.',
            );
          } catch {
            set('Không thể kết nối.');
          }
          wait(false);
        }}
      >
        <b style={{ color: '#00856b' }}>LingoStep · Admin</b>
        <h1>Xác thực hai lớp</h1>
        <p>
          {backup
            ? 'Nhập một mã khôi phục chưa sử dụng.'
            : 'Nhập mã 6 chữ số trong Google Authenticator.'}
        </p>
        <input
          key={String(backup)}
          aria-label="Mã xác thực"
          name="code"
          required
          autoComplete="one-time-code"
          inputMode={backup ? 'text' : 'numeric'}
          placeholder={backup ? 'Mã khôi phục' : '000000'}
          maxLength={backup ? 24 : 6}
        />
        {error && <p role="alert">{error}</p>}
        <button disabled={busy}>Xác minh</button>
        <button
          type="button"
          className="soft35"
          onClick={() => {
            toggle(!backup);
            set('');
          }}
        >
          {backup ? 'Dùng Google Authenticator' : 'Dùng mã khôi phục'}
        </button>
        <a href="/login">Quay lại đăng nhập</a>
      </form>
    </main>
  );
}
