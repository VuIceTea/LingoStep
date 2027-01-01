'use client';
import { useState, useEffect, useRef, type FormEvent } from 'react';
import TrustedDevices from '../trusted-devices';
import { LuLogOut, LuX } from 'react-icons/lu';
import Mfa from '../admin/sessions/mfa';
import { Header } from '../home/header';
import { Footer } from '../home/footer';
import { Panel } from '../home/panel';
import { StudentDialog } from '../student/dialog';
import { policies } from '../home/policies';
import { Icon } from '../student/icons';
import { request, type Account } from '../student/client';
import '../student/student.css';
import './settings.css';

type Profile = Account & {
  birthday: string | null;
  gender: string | null;
  hasPassword: boolean;
  providers: string[];
  sessions: {
    id: string;
    device: string | null;
    created_at: string;
    current: boolean;
  }[];
};
const names = [
  'Thông tin cá nhân',
  'Mật khẩu và bảo mật',
  'Tài khoản liên kết',
  'Phiên đăng nhập',
  'Đăng xuất',
];
const symbols = [
  'M3 8Q3 5 6 5H18Q21 5 21 8V18Q21 20 18 20H6Q3 20 3 18ZM8 3V7M16 3V7M10 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M5 17q3-4 6 0M14 11h4m-4 4h3',
  'M12 2 21 6V11Q21 18 12 22Q3 18 3 11V6ZM9 12l2 2 4-5',
  'M9 14l6-5M10 7l3-3a5 5 0 0 1 7 7l-3 3M14 17l-3 3a5 5 0 0 1-7-7l3-3',
  'M11 16H3V4H20V7M8 16v4m-4 0h7m3-10h8v11h-8zM18 18h.1',
  'M10 3H4v18h6m-1-9h12m-5-5 5 5-5 5',
];
const genders = [
  ['female', 'Nữ'],
  ['male', 'Nam'],
  ['other', 'Khác'],
  ['', 'Không chia sẻ'],
];
function Glyph({ i }: { i: number }) {
  return (
    <svg
      aria-hidden="true"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      stroke="currentColor"
      fill="none"
      strokeWidth="1.8"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d={symbols[i]} />
    </svg>
  );
}
async function compress(file: File) {
  if (file.size > 5242880 || !['image/jpeg', 'image/png'].includes(file.type))
    throw Error('Chọn ảnh JPG hoặc PNG tối đa 5 MB.');
  const image = await createImageBitmap(file);
  const c = document.createElement('canvas');
  c.width = c.height = 288;
  const ctx = c.getContext('2d')!,
    size = Math.min(image.width, image.height);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 288, 288);
  ctx.drawImage(
    image,
    (image.width - size) / 2,
    (image.height - size) / 2,
    size,
    size,
    0,
    0,
    288,
    288,
  );
  image.close();
  const avatar = c.toDataURL('image/jpeg', 0.8);
  return avatar.length <= 80000 ? avatar : c.toDataURL('image/jpeg', 0.45);
}
const reload = async () => {};
export default function Settings() {
  const [user, set] = useState<Profile>(),
    [tab, choose] = useState(0),
    [panel, open] = useState(''),
    [busy, wait] = useState(false),
    [error, warn] = useState(''),
    [message, say] = useState('');
  const [gender, pick] = useState(''),
    [avatar, photo] = useState<string | null>(null),
    [confirm, ask] = useState<{
      title: string;
      logoutHint?: string;
      action: () => Promise<void>;
    }>();
  const modal = useRef<HTMLDialogElement>(null),
    form = useRef<HTMLFormElement>(null),
    file = useRef<HTMLInputElement>(null),
    menu = useRef<HTMLDetailsElement>(null),
    elapsed = useRef(0);
  function reset(u: Profile) {
    pick(u.gender || '');
    photo(u.avatar ?? null);
    form.current?.reset();
  }
  async function load() {
    const u = await request<Profile>('me/settings');
    set(u);
    reset(u);
  }
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const i = Number(params.get('tab'));
    if ([1, 2, 3].includes(i)) choose(i);
    if (params.has('linked')) say('Đã liên kết tài khoản.');
    if (params.has('error'))
      warn(
        params.get('error') === 'exists'
          ? 'Liên kết đã tồn tại hoặc tài khoản này thuộc người dùng khác.'
          : 'Liên kết chưa thành công. Vui lòng thử lại.',
      );
    history.replaceState(null, '', location.pathname);
    load().catch((e) => warn(e.message));
    function outside(e: Event) {
      if (menu.current && !menu.current.contains(e.target as Node))
        menu.current.open = false;
    }
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, []);
  useEffect(() => {
    if (confirm) modal.current?.showModal();
  }, [confirm]);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    warn('');
    say('');
    try {
      await fn();
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Vui lòng thử lại.');
    } finally {
      wait(false);
    }
  }
  function send(path: string, body?: unknown) {
    return request('me/settings/' + path, 'POST', body);
  }
  function revoke(id: string) {
    ask({
      title:
        id === 'others'
          ? 'Đăng xuất tất cả thiết bị khác?'
          : 'Đăng xuất thiết bị này?',
      logoutHint:
        id === 'others'
          ? 'Bạn vẫn đăng nhập trên thiết bị hiện tại.'
          : 'Bạn sẽ cần đăng nhập lại trên thiết bị đã chọn.',
      action: async () => {
        await send('revoke', { id });
        await load();
        say('Đã thu hồi phiên đăng nhập.');
      },
    });
  }
  function password(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const el = e.currentTarget;
    const { current, password, repeat } = Object.fromEntries(new FormData(el));
    void run(async () => {
      if (password !== repeat) throw Error('Mật khẩu nhập lại chưa khớp.');
      if (password === current)
        throw Error('Mật khẩu mới phải khác mật khẩu hiện tại.');
      const r = await fetch('/api/auth/student', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: 'me/settings/password',
          method: 'POST',
          body: { current, password },
        }),
      });
      if (!r.ok)
        throw Error(
          r.status === 403
            ? 'Mật khẩu hiện tại không đúng.'
            : 'Chưa đổi được mật khẩu. Hãy thử lại sau.',
        );
      el.reset();
      await load();
      say('Đã đổi mật khẩu và đăng xuất các thiết bị khác.');
    });
  }
  if (!user)
    return <main className="wrap section">{error || 'Đang tải cài đặt…'}</main>;
  const u = user;
  function change(i: number) {
    if (i === 4) {
      ask({
        title: 'Đăng xuất khỏi LingoStep?',
        logoutHint:
          'Bạn sẽ cần đăng nhập lại để tiếp tục học trên thiết bị này.',
        action: async () => {
          const res = await fetch('/api/auth/logout', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
          });
          if (!res.ok) throw Error('Chưa thể đăng xuất.');
          location.replace('/');
        },
      });
      return;
    }
    reset(u);
    choose(i);
    say('');
    warn('');
  }
  function navigate(n: string) {
    if (n === 'settings') {
      change(0);
      return;
    }
    open(n);
  }
  const save = (
    <div className="savebar">
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          reset(u);
          say('');
          warn('');
        }}
      >
        Hủy
      </button>
      <button disabled={busy} className="cta">
        {busy ? 'Đang lưu…' : 'Lưu thay đổi'}
      </button>
    </div>
  );
  return (
    <div id="student">
      <Header user={u} settings open={navigate} />
      <main className="wrap settings">
        <div className="crumb">
          <a href="/">Trang chủ</a>　›　Cài đặt tài khoản
        </div>
        <h1>Cài đặt tài khoản</h1>
        <div className="grid">
          <div className="box side">
            {names.map((t, i) => (
              <button
                key={t}
                disabled={busy}
                className={tab === i ? 'on' : ''}
                aria-pressed={tab === i}
                onClick={() => change(i)}
              >
                <Glyph i={i} />
                {t}
              </button>
            ))}
          </div>
          <div className="box sheet">
            <h2>{names[tab]}</h2>
            {tab === 0 && (
              <>
                <p>
                  Quản lý ảnh đại diện và thông tin hiển thị trên LingoStep.
                </p>
                <form
                  ref={form}
                  key={u.displayName + u.birthday}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const d = new FormData(e.currentTarget);
                    void run(async () => {
                      await send('profile', {
                        displayName: d.get('displayName'),
                        birthday: d.get('birthday') || null,
                        gender: gender || null,
                        avatar,
                      });
                      await load();
                      say('Đã lưu thay đổi.');
                    });
                  }}
                >
                  <div className="pic">
                    {avatar ? (
                      <img alt="Ảnh đại diện" src={avatar} />
                    ) : (
                      <b className="portrait">
                        {u.displayName
                          .split(' ')
                          .slice(-2)
                          .map((n) => n[0])
                          .join('')
                          .toUpperCase()}
                      </b>
                    )}
                    <div>
                      <div className="inline">
                        <button
                          type="button"
                          onClick={() => file.current?.click()}
                        >
                          Đổi ảnh
                        </button>
                        <button
                          type="button"
                          disabled={!avatar}
                          onClick={() => photo(null)}
                        >
                          Xóa ảnh
                        </button>
                      </div>
                      <p>JPG hoặc PNG, tối đa 5 MB.</p>
                    </div>
                  </div>
                  <input
                    ref={file}
                    style={{ display: 'none' }}
                    type="file"
                    accept="image/jpeg,image/png"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void run(async () => photo(await compress(f)));
                    }}
                  />
                  <div className="fields">
                    <label className="wide">
                      Tên hiển thị
                      <input
                        name="displayName"
                        minLength={2}
                        maxLength={80}
                        defaultValue={u.displayName}
                        required
                      />
                    </label>
                    <label>
                      Ngày sinh
                      <input
                        type="date"
                        name="birthday"
                        min="1900-01-01"
                        max={new Date(Date.now() + 25200000)
                          .toISOString()
                          .slice(0, 10)}
                        defaultValue={u.birthday || ''}
                      />
                    </label>
                    <div>
                      Giới tính
                      <details
                        ref={menu}
                        className="gender"
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') e.currentTarget.open = false;
                        }}
                      >
                        <summary aria-label="Giới tính">
                          {genders.find((g) => g[0] === gender)?.[1]}
                          <Icon name="down" />
                        </summary>
                        <div className="optionsList">
                          {genders.map(([value, t]) => (
                            <button
                              type="button"
                              key={t}
                              className={gender === value ? 'activeChoice' : ''}
                              onClick={() => {
                                pick(value);
                                menu.current!.open = false;
                                menu.current?.querySelector('summary')?.focus();
                              }}
                            >
                              {t}
                              {gender === value && <Icon name="check" />}
                            </button>
                          ))}
                        </div>
                      </details>
                    </div>
                    <label className="wide">
                      Địa chỉ email
                      <input readOnly value={u.email} />
                    </label>
                    <div
                      className="status"
                      style={
                        u.emailVerified
                          ? { background: '#e4f8ed', color: '#00795e' }
                          : {}
                      }
                    >
                      <Icon name={u.emailVerified ? 'check' : 'mail'} />
                      {u.emailVerified
                        ? 'Email đã xác minh'
                        : 'Email chưa xác minh'}
                      {!u.emailVerified && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            ask({
                              title:
                                'Gửi liên kết xác minh đến ' + u.email + '?',
                              action: async () => {
                                await request('me/email-verification', 'POST');
                                await load();
                                say('Vui lòng kiểm tra hộp thư.');
                              },
                            })
                          }
                        >
                          Xác minh ngay →
                        </button>
                      )}
                    </div>
                  </div>
                  {save}
                </form>
              </>
            )}
            {tab === 1 && <TrustedDevices />}
            {tab === 1 && u.hasPassword && (
              <div className="personal36">
                <Mfa reload={load} />
              </div>
            )}
            {tab === 1 &&
              (u.hasPassword ? (
                <form ref={form} className="password" onSubmit={password}>
                  <p>Đổi mật khẩu sẽ đăng xuất các thiết bị khác.</p>
                  {[
                    'Mật khẩu hiện tại',
                    'Mật khẩu mới',
                    'Nhập lại mật khẩu mới',
                  ].map((t, i) => (
                    <label key={t}>
                      {t}
                      <input
                        name={['current', 'password', 'repeat'][i]}
                        type="password"
                        required
                        autoComplete={i ? 'new-password' : 'current-password'}
                        minLength={i ? 8 : 1}
                        maxLength={128}
                        placeholder={i === 1 ? 'Ít nhất 8 ký tự' : t}
                      />
                    </label>
                  ))}
                  {save}
                </form>
              ) : (
                <p>
                  Bạn đăng nhập qua mạng xã hội. Hãy đổi mật khẩu tại nhà cung
                  cấp đang liên kết.
                </p>
              ))}
            {tab === 2 && (
              <>
                <p>Chọn cách bạn muốn đăng nhập vào LingoStep.</p>
                {['Google', 'Facebook'].map((t, i) => {
                  const provider = t.toLowerCase(),
                    linked = u.providers.includes(provider),
                    last = linked && !u.hasPassword && u.providers.length === 1;
                  return (
                    <div className="socialRow" key={t}>
                      <b className={'brand brand' + i}>{i ? 'f' : 'G'}</b>
                      <div>
                        {t}
                        <small>
                          {last
                            ? 'Phương thức đăng nhập duy nhất'
                            : linked
                              ? 'Đã liên kết'
                              : 'Chưa liên kết'}
                        </small>
                      </div>
                      {linked ? (
                        <button
                          disabled={busy || last}
                          onClick={() =>
                            ask({
                              title: 'Hủy liên kết ' + t + '?',
                              action: async () => {
                                await send('unlink', { provider });
                                await load();
                                say('Đã hủy liên kết ' + t + '.');
                              },
                            })
                          }
                        >
                          Hủy liên kết
                        </button>
                      ) : (
                        <form
                          method="post"
                          action={'/api/auth/' + provider + '/start'}
                        >
                          <button>Liên kết</button>
                        </form>
                      )}
                    </div>
                  );
                })}
              </>
            )}
            {tab === 3 && (
              <>
                <p>Kiểm tra các thiết bị đang truy cập tài khoản của bạn.</p>
                {u.sessions.map((s) => (
                  <div className="socialRow" key={s.id}>
                    <Glyph i={3} />
                    <div>
                      {s.device || 'Phiên đăng nhập'}
                      <small>
                        {s.current ? 'Thiết bị hiện tại · ' : ''}
                        {new Date(s.created_at).toLocaleString('vi-VN')}
                      </small>
                    </div>
                    {!s.current && (
                      <button disabled={busy} onClick={() => revoke(s.id)}>
                        Đăng xuất
                      </button>
                    )}
                  </div>
                ))}
                {u.sessions.some((s) => !s.current) && (
                  <button
                    className="cta"
                    style={{ marginTop: 24 }}
                    onClick={() => revoke('others')}
                  >
                    Đăng xuất các thiết bị khác
                  </button>
                )}
              </>
            )}
            {error && <p role="alert">{error}</p>}
            {message && <p role="status">{message}</p>}
          </div>
        </div>
      </main>
      <Footer student open={navigate} />
      {confirm && (
        <dialog
          ref={modal}
          className={confirm.logoutHint ? 'settings-logout' : 'student-dialog'}
          aria-labelledby="settings-confirm-title"
          aria-describedby={confirm.logoutHint ? 'logout-hint' : undefined}
          onClose={() => ask(undefined)}
        >
          {confirm.logoutHint && (
            <>
              <button
                className="logout-close"
                aria-label="Đóng"
                onClick={() => modal.current?.close()}
              >
                <LuX />
              </button>
              <span className="logout-icon" aria-hidden="true">
                <LuLogOut />
              </span>
            </>
          )}
          <h2 id="settings-confirm-title">{confirm.title}</h2>
          {confirm.logoutHint && <p id="logout-hint">{confirm.logoutHint}</p>}
          <div className={confirm.logoutHint ? 'logout-actions' : undefined}>
            {confirm.logoutHint && (
              <button onClick={() => modal.current?.close()}>Hủy</button>
            )}
            <button
              className={confirm.logoutHint ? 'logout-submit' : 'cta'}
              onClick={() => {
                ask(undefined);
                void run(confirm.action);
              }}
            >
              {confirm.logoutHint ? 'Đăng xuất' : 'Xác nhận'}
            </button>
            {!confirm.logoutHint && (
              <button onClick={() => ask(undefined)}>Hủy</button>
            )}
          </div>
        </dialog>
      )}
      {panel &&
        (Object.hasOwn(policies, panel) ? (
          <Panel name={panel} open={open} signedIn />
        ) : (
          <StudentDialog
            key={panel}
            name={panel}
            open={open}
            refresh={reload}
            account={u}
            elapsed={elapsed}
          />
        ))}
    </div>
  );
}
