'use client';
import { useState, useEffect } from 'react';
import { SiteLogo } from '../../site';
import {
  LuShieldCheck,
  LuArrowLeft,
  LuKeyRound,
  LuArrowRight,
} from 'react-icons/lu';
import './verify.css';
function Brand() {
  return (
    <>
      <div className="brand35">
        <SiteLogo />
      </div>
      <div className="shield35">
        <LuShieldCheck size={32} aria-hidden />
      </div>
    </>
  );
}
function Otp() {
  const [code, update] = useState(''),
    [pos, focus] = useState(0);
  return (
    <div className="otp35">
      {Array.from({ length: 6 }, (_, i) => (
        <span
          key={i}
          aria-hidden
          className={i === Math.min(pos, 5) ? 'active35' : ''}
        >
          {code[i]}
        </span>
      ))}
      <input
        name="code"
        aria-label="Mã xác thực 6 chữ số"
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        pattern="[0-9]{6}"
        title="Nhập đủ 6 chữ số"
        value={code}
        onSelect={(e) => focus(e.currentTarget.selectionStart ?? 0)}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, '').slice(0, 6);
          update(v);
          focus(v.length);
        }}
        onPaste={(e) => {
          const v = e.clipboardData.getData('text').replace(/\D/g, '');
          if (v.length === 6) {
            e.preventDefault();
            update(v);
            focus(6);
          }
        }}
        onClick={(e) => {
          const el = e.currentTarget;
          const i = Math.min(
            code.length,
            Math.floor(
              ((e.clientX - el.getBoundingClientRect().left) * 6) /
                el.clientWidth,
            ),
          );
          el.setSelectionRange(i, i + 1);
          focus(i);
        }}
      />
    </div>
  );
}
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
          <Brand />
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
        <Brand />
        <h1>{backup ? 'Mã khôi phục' : 'Xác thực hai lớp'}</h1>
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
        {backup ? (
          <input
            className="backup35"
            aria-label="Mã khôi phục"
            name="code"
            required
            autoComplete="one-time-code"
            placeholder="Mã khôi phục"
            maxLength={24}
          />
        ) : (
          <Otp />
        )}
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
        <button disabled={busy || !pair}>
          {busy ? 'Đang xác minh…' : 'Xác minh'} <LuArrowRight size={18} />
        </button>
        {pair && !pair.setup && (
          <button
            type="button"
            disabled={busy}
            className="soft35"
            onClick={() => {
              toggle(!backup);
              set('');
            }}
          >
            <LuKeyRound size={16} />
            {backup ? 'Dùng Google Authenticator' : 'Dùng mã khôi phục'}
          </button>
        )}
        <a className="back35" href="/login">
          <LuArrowLeft size={16} />
          Quay lại đăng nhập
        </a>
      </form>
    </main>
  );
}
