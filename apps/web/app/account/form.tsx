'use client';
import {SiteLogo} from '../site';
import { useState, type FormEvent } from 'react';
import { Forgot } from './forgot';
import { Panel } from '../home/panel';
import { SocialButtons } from './social';
import './account.css';
const errors: Record<string, string> = {
  locked:'Tài khoản đang tạm khóa. Hãy thử lại sau hoặc liên hệ quản trị viên.',blocked:'Địa chỉ IP này đã bị chặn đăng nhập.',
  config:
    'Phương thức này chưa được cấu hình. Bạn có thể đăng nhập bằng email.',
  exists:
    'Email đã có tài khoản. Vui lòng đăng nhập bằng phương thức đã dùng trước đây.',
  email:
    'Không thể đăng nhập. Hãy kiểm tra quyền chia sẻ email hoặc dùng email và mật khẩu.',
  provider: 'Không kết nối được dịch vụ đăng nhập. Vui lòng thử lại.',
  state: 'Phiên xác thực đã hết hạn. Vui lòng thử lại.',
  cancel: 'Bạn đã hủy đăng nhập.',
};
function Icon({ path }: { path: string }) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}
export default function Account({
  register = false,
  registered = false,
  reset = false,
  error = '',
}: {
  register?: boolean;
  registered?: boolean;
  reset?: boolean;
  error?: string;
}) {
  const [visible, toggle] = useState(false),
    [busy, setBusy] = useState(false),
    [panel, open] = useState(''),
    [warning, warn] = useState(
      Object.hasOwn(errors, error) ? errors[error] : '',
    );
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const displayName = String(form.get('displayName') || '').trim();
    if (register && displayName.length < 2)
      return warn('Tên hiển thị cần ít nhất 2 ký tự.');
    setBusy(true);
    warn('');
    try {
      const res = await fetch(
        '/api/auth/' + (register ? 'register' : 'login'),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            displayName,
            email: form.get('email'),
            password: form.get('password'),
            remember: form.has('remember'),
          }),
        },
      );
      if(res.status===202&&!register){location.replace('/login/verify');return}
      if (res.ok) {
        location.replace(register ? '/login?registered=1' : '/');
        return;
      }
      warn(
        res.status===423?errors.locked:res.status===403?errors.blocked:res.status === 409
          ? 'Email đã được đăng ký.'
          : res.status === 401
            ? 'Email hoặc mật khẩu không đúng.'
            : res.status === 429
              ? 'Bạn đã thử quá nhiều lần. Vui lòng đợi một phút.'
              : res.status === 400
                ? 'Vui lòng kiểm tra lại thông tin đã nhập.'
                : errors.provider,
      );
    } catch {
      warn(errors.provider);
    }
    setBusy(false);
  }
  return (
    <main id="auth" className={register ? 'reg' : ''}>
      <div className="authLeft">
        <div className="authTop">
          <a className="logo" href="/"><SiteLogo/></a>
          <a href="/">
            <Icon path="M20 12H4m6-6-6 6 6 6" />
            Trang chủ
          </a>
        </div>
        <div className="authCenter">
          <form id="account" onSubmit={submit}>
            <h1 id="welcome">
              {register ? 'Tạo tài khoản' : 'Chào bạn trở lại!'}
            </h1>
            <p id="lead">
              {register
                ? 'Đăng ký miễn phí để bắt đầu học cùng LingoStep.'
                : reset
                  ? 'Mật khẩu đã được thay đổi. Hãy đăng nhập lại.'
                  : registered
                    ? 'Đăng ký thành công! Bạn có thể xác minh email trong Cài đặt sau khi đăng nhập.'
                    : 'Đăng nhập để tiếp tục học cùng LingoStep.'}
            </p>
            <div id="fields">
              {register && (
                <div className="field">
                  <label htmlFor="nickname">Tên hiển thị</label>
                  <div>
                    <Icon path="M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a8 6 0 0 1 16 0v2" />
                    <input
                      id="nickname"
                      name="displayName"
                      autoComplete="nickname"
                      minLength={2}
                      maxLength={80}
                      required
                      placeholder="Nguyễn Minh Anh"
                    />
                  </div>
                </div>
              )}
              <div className="field">
                <label htmlFor="mail">Email</label>
                <div>
                  <Icon path="M5 4h14q3 0 3 3v10q0 3-3 3H5q-3 0-3-3V7q0-3 3-3ZM3 6l9 7 9-7" />
                  <input
                    type="email"
                    id="mail"
                    name="email"
                    autoComplete="email"
                    maxLength={254}
                    placeholder="ban@example.com"
                    required
                  />
                </div>
              </div>
              <div className="field">
                <label htmlFor="pw">Mật khẩu</label>
                <div>
                  <Icon path="M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM7 10V7a5 5 0 0 1 10 0v3M12 14v3" />
                  <input
                    id="pw"
                    name="password"
                    type={visible ? 'text' : 'password'}
                    autoComplete={
                      register ? 'new-password' : 'current-password'
                    }
                    minLength={register ? 8 : 1}
                    maxLength={128}
                    required
                    placeholder={register ? 'Ít nhất 8 ký tự' : 'Nhập mật khẩu'}
                  />
                  <button
                    type="button"
                    id="reveal"
                    aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    aria-pressed={visible}
                    onClick={() => toggle(!visible)}
                  >
                    <Icon path="M2 12Q12 -4 22 12Q12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0" />
                  </button>
                </div>
              </div>
            </div>
            {register ? (
              <div className="options">
                <label>
                  <input type="checkbox" required />
                  <span>
                    Tôi đồng ý với{' '}
                    <button type="button" onClick={() => open('terms')}>
                      Điều khoản sử dụng
                    </button>{' '}
                    và{' '}
                    <button type="button" onClick={() => open('privacy')}>
                      Chính sách bảo mật
                    </button>
                    .
                  </span>
                </label>
              </div>
            ) : (
              <div className="options">
                <label>
                  <input type="checkbox" name="remember" />
                  Ghi nhớ đăng nhập
                </label>
                <button type="button" onClick={() => open('forgot')}>
                  Quên mật khẩu?
                </button>
              </div>
            )}
            {warning && (
              <p role="alert" id="warning">
                {warning}
              </p>
            )}
            <button className="cta" id="submitAuth" disabled={busy}>
              {busy ? 'Đang xử lý…' : register ? 'Tạo tài khoản' : 'Đăng nhập'}
              <Icon path="M4 12h16m-6-6 6 6-6 6" />
            </button>
            <SocialButtons />
            <p className="switch">
              {register ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}{' '}
              <a href={register ? '/login' : '/register'}>
                {register ? 'Đăng nhập' : 'Đăng ký ngay'}
              </a>
            </p>
          </form>
        </div>
      </div>
      <aside className="authPhoto">
        <img alt="" src={register ? '/home/campus.webp' : '/home/login.webp'} />
        <div>
          <strong>
            {register ? 'Bắt đầu hôm nay,' : 'Học từng chút,'}
            <br />
            <em>{register ? 'tự tin mỗi ngày.' : 'tiến thật xa.'}</em>
          </strong>
          <p>
            {register
              ? 'Học theo nhịp của bạn, từ thẻ từ vựng đầu tiên đến bài thi thử.'
              : 'Tiếp tục hành trình chinh phục IELTS và TOEIC cùng LingoStep.'}
          </p>
        </div>
      </aside>
      {panel === 'forgot' ? (
        <Forgot close={() => open('')} />
      ) : (
        panel && <Panel name={panel} open={open} />
      )}
    </main>
  );
}
