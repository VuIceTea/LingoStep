'use client';
import { useRef, useEffect, useState } from 'react';
import { Icon } from '../icons';
import './mfa.css';
const names = {
  setup: 'Bật xác thực',
  enable: 'Xác nhận kích hoạt',
  renew: 'Tạo lại mã',
  disable: 'Tắt 2FA',
  done: 'Mã khôi phục',
};
type Mode = keyof typeof names;
export default function Mfa({ reload }: { reload: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null),
    [state, set] = useState<{
      required: boolean;
      enabled: boolean;
      remaining: number;
    }>(),
    [mode, change] = useState<Mode>('setup'),
    [pair, scan] = useState<{ qr: string; secret: string; ticket: string }>(),
    [codes, save] = useState<string[]>([]),
    [error, warn] = useState(''),
    [busy, wait] = useState(false);
  async function call(action: string, values = {}) {
    const r = await fetch('/api/auth/mfa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...values }),
    });
    if (!r.ok)
      throw Error(
        r.status >= 500
          ? 'Không thể kết nối dịch vụ 2FA.'
          : 'Kiểm tra mật khẩu và mã xác thực. Nếu vừa dùng mã, hãy đợi mã mới.',
      );
    return r.json();
  }
  function status() {
    call('status')
      .then(set)
      .catch(() => warn('Không tải được trạng thái 2FA.'));
  }
  useEffect(() => {
    status();
  }, []);
  function open(m: Mode) {
    warn('');
    change(m);
    dialog.current?.showModal();
  }
  function close() {
    dialog.current?.close();
    scan(undefined);
    save([]);
    warn('');
    change('setup');
    dialog.current?.querySelector('form')?.reset();
  }
  return (
    <>
      <section className="current34">
        <span className="device34">
          <Icon n="shield" />
        </span>
        <div>
          <h2>
            Xác thực hai lớp{' '}
            <span className={'pill34 ' + (state?.enabled ? 'active' : '')}>
              {state ? (state.enabled ? 'Đã bật' : 'Chưa bật') : '…'}
            </span>
          </h2>
          <p>
            {state?.enabled
              ? 'Google Authenticator · Còn ' +
                state.remaining +
                ' mã khôi phục'
              : state
                ? 'Bảo vệ tài khoản của bạn bằng Google Authenticator.'
                : error}
          </p>
        </div>
        {state?.enabled ? (
          <>
            <button className="btn" onClick={() => open('renew')}>
              Tạo lại mã
            </button>
            {state.required ? (
              <strong>2FA bắt buộc</strong>
            ) : (
              <button className="end34" onClick={() => open('disable')}>
                Tắt 2FA
              </button>
            )}
          </>
        ) : (
          <button
            className="btn"
            onClick={() => (state ? open('setup') : status())}
          >
            {state ? 'Thiết lập 2FA' : 'Thử lại'}
          </button>
        )}
      </section>
      <dialog
        ref={dialog}
        className="mfa35"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy && mode !== 'done') close();
        }}
      >
        <form
          key={mode}
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            if (mode === 'done') {
              close();
              return;
            }
            wait(true);
            warn('');
            try {
              const data = await call(mode, {
                ...Object.fromEntries(new FormData(e.currentTarget)),
                ticket: pair?.ticket,
              });
              if (mode === 'setup') {
                scan(data);
                change('enable');
              } else {
                scan(undefined);
                status();
                reload();
                if (data.codes) {
                  save(data.codes);
                  change('done');
                } else close();
              }
            } catch (err) {
              warn((err as Error).message);
            } finally {
              wait(false);
            }
          }}
        >
          <h2>{names[mode]}</h2>
          {mode === 'done' ? (
            <>
              <p>
                Lưu riêng 10 mã này ngay. Mỗi mã dùng một lần và chỉ hiển thị
                tại đây.
              </p>
              <div className="codes35">
                {codes.map((c) => (
                  <code key={c}>{c.match(/.{4}/g)?.join('-')}</code>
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
            </>
          ) : (
            <>
              <p>
                {mode === 'setup'
                  ? 'Nhập mật khẩu hiện tại để nhận mã QR. Sau khi bật, các thiết bị khác sẽ đăng xuất.'
                  : mode === 'enable'
                    ? 'Quét mã trong Google Authenticator hoặc nhập khóa bên dưới trong 5 phút.'
                    : mode === 'renew'
                      ? 'Bộ mã cũ sẽ hết hiệu lực ngay khi xác nhận.'
                      : 'Tài khoản sẽ không còn yêu cầu mã xác thực khi đăng nhập.'}
              </p>
              {pair ? (
                <>
                  <img
                    width="204"
                    height="204"
                    src={pair.qr}
                    alt="Quét bằng Google Authenticator"
                  />
                  <code>{pair.secret}</code>
                </>
              ) : (
                <input
                  type="password"
                  required
                  name="password"
                  placeholder="Mật khẩu hiện tại"
                  autoComplete="current-password"
                />
              )}
              {mode !== 'setup' && (
                <input
                  name="code"
                  required
                  maxLength={mode === 'enable' ? 6 : 24}
                  placeholder={
                    mode === 'enable'
                      ? 'Mã 6 chữ số'
                      : 'Mã xác thực hoặc mã khôi phục'
                  }
                  autoComplete="one-time-code"
                />
              )}
              {error && <p role="alert">{error}</p>}
              <button
                type="button"
                className="soft35"
                disabled={busy}
                onClick={close}
              >
                Hủy
              </button>
            </>
          )}
          <button disabled={busy}>
            {mode === 'done' ? 'Đã lưu mã' : names[mode]}
          </button>
        </form>
      </dialog>
    </>
  );
}
