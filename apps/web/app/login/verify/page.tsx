'use client';
import { useState, useEffect } from 'react';
import '../../admin/sessions/mfa.css';
export default function Verify() {
  const [error, set] = useState(''),
    [busy, wait] = useState(false),
    [backup, toggle] = useState(false);
  const [pair, scan] = useState<{
      setup: boolean;
      secret?: string;
      qr?: string;
    }>(),
    [codes, save] = useState<string[]>();
  useEffect(() => {
    fetch('/api/auth/pending', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        scan(await r.json());
      })
      .catch(() => set('Phiên xác minh đã hết hạn. Hãy đăng nhập lại.'));
  }, []);
  if (codes)
    return (
      <main className="verify35">
        <section className="mfa35">
          <h1>Đã bật xác thực hai lớp</h1>
          <p>
            Lưu 10 mã khôi phục này trước khi tiếp tục. Mỗi mã chỉ dùng một lần.
          </p>
          <div className="codes35">
            {codes.map((c) => (
              <code key={c}>{c}</code>
            ))}
          </div>
          <a
            download="LingoStep-recovery.txt"
            href={
              'data:text/plain;charset=utf-8,' +
              encodeURIComponent(codes.join('\n'))
            }
          >
            Tải mã khôi phục
          </a>
          <button onClick={() => location.replace('/')}>
            Đã lưu, tiếp tục
          </button>
        </section>
      </main>
    );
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
                trust: !backup && new FormData(e.currentTarget).has('trust'),
              }),
            });
            if (r.ok) {
              const data = await r.json();
              if (data.codes) save(data.codes);
              else location.replace('/');
              return;
            }
            set(
              r.status === 423
                ? 'Tài khoản đang tạm khóa. Hãy liên hệ quản trị viên.'
                : r.status === 403
                  ? 'IP đã bị chặn đăng nhập.'
                  : r.status === 410
                    ? 'Phiên xác minh đã hết hạn. Hãy đăng nhập lại.'
                    : 'Mã không đúng, đã dùng hoặc đã hết hạn. Sau 5 lần sai, hãy đợi 5 phút.',
            );
          } catch {
            set('Không thể kết nối.');
          }
          wait(false);
        }}
      >
        <b style={{ color: '#00856b' }}>LingoStep</b>
        <h1>Xác thực hai lớp</h1>
        {pair?.setup && (
          <>
            <p>
              Vai trò của bạn yêu cầu 2FA. Quét mã QR bằng Google Authenticator
              hoặc nhập khóa dưới đây.
            </p>
            <img
              src={pair.qr}
              alt="Quét bằng Google Authenticator"
              width={210}
              height={210}
            />
            <code>{pair.secret}</code>
          </>
        )}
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
        {!backup && (
          <label className="remember38">
            <input type="checkbox" name="trust" />
            Ghi nhớ thiết bị này trong 30 ngày
          </label>
        )}
        {!backup && (
          <small>
            Chỉ chọn trên thiết bị cá nhân. Bạn vẫn cần đăng nhập mỗi khi hết
            phiên.
          </small>
        )}
        {error && <p role="alert">{error}</p>}
        <button disabled={busy || !pair}>Xác minh</button>
        {pair && !pair.setup && (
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
        )}
        <a href="/login">Quay lại đăng nhập</a>
      </form>
    </main>
  );
}
