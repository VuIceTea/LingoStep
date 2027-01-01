'use client';
import { useState, useRef, useEffect, type CSSProperties } from 'react';
import { Icon } from '../icons';
import { Pick } from '../orders/orders';
import './sessions.css';
import TrustedDevices from '../../trusted-devices';
import Protection from './protection';
import Policy from './policy';
import Mfa from './mfa';
type Row = {
  id: string;
  user_id: string;
  name: string;
  device: string | null;
  device_type: string | null;
  login_ip: string | null;
  login_method: string | null;
  created_at: string;
  last_active_at?: string;
  expires_at?: string;
  revoked_at?: string;
  current: boolean;
  state: 'active' | 'fail' | 'out' | 'expired' | 'locked';
};
const labels = {
  active: 'Hoạt động',
  fail: 'Thất bại',
  out: 'Đã đăng xuất',
  expired: 'Hết hạn',
  locked: 'Đã khóa',
};
const devices: Record<string, string> = {
  pc: 'Máy tính',
  phone: 'Điện thoại',
  tablet: 'Máy tính bảng',
  unknown: 'Không xác định',
};
const api = '/api/auth/admin-sessions',
  missing = 'Chưa ghi nhận';
const time = (x?: string) =>
  x
    ? new Date(x).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
    : missing;
const methods: Record<string, string> = {
  password: 'Mật khẩu',
  google: 'Google',
  facebook: 'Facebook',
};
const type = (r: Row) =>
  r.device_type ||
  (/Android|iOS/.test(r.device || '')
    ? 'phone'
    : /Windows|macOS|Linux/.test(r.device || '')
      ? 'pc'
      : 'unknown');
function badge(r: Row) {
  return (
    <span className={'pill34 ' + r.state}>
      {r.current ? 'Hiện tại' : labels[r.state]}
    </span>
  );
}
function device(r: Row) {
  return (
    <span className="device34">
      <Icon
        n={
          type(r) === 'phone'
            ? 'phone34'
            : type(r) === 'tablet'
              ? 'tablet34'
              : 'screen'
        }
      />
    </span>
  );
}
export default function Sessions() {
  const [data, set] = useState<{ me: string; rows: Row[] }>(),
    [mode, tab] = useState(0),
    [card, highlight] = useState(0),
    [person, account] = useState(''),
    [kind, category] = useState(''),
    [status, result] = useState(''),
    [query, search] = useState(''),
    [notice, tell] = useState(''),
    [error, fail] = useState(''),
    [busy, wait] = useState(false),
    [selected, choose] = useState<Row | 'others'>(),
    [confirm, ask] = useState(false),
    dialog = useRef<HTMLDialogElement>(null),
    seq = useRef(0);
  async function load() {
    const n = ++seq.current;
    try {
      const res = await fetch(api, { cache: 'no-store' });
      if (res.status === 401) {
        location.replace('/login');
        return;
      }
      if (!res.ok) throw Error();
      const next = await res.json();
      if (n === seq.current) set(next);
    } catch {
      fail('Không tải được danh sách phiên.');
    }
  }
  useEffect(() => {
    void load();
    const timer = setInterval(load, 15000);
    const find = (e: Event) =>
      search((e as CustomEvent<string>).detail.trim().toLowerCase());
    window.addEventListener('admin-search', find);
    return () => {
      clearInterval(timer);
      window.removeEventListener('admin-search', find);
    };
  }, []);
  const rows = data?.rows ?? [],
    live = rows.filter((r) => r.state === 'active'),
    mine = live.filter((r) => r.user_id === data?.me && !r.current),
    me = live.find((r) => r.current),
    history = rows.filter(
      (r) => Date.parse(r.created_at) >= Date.now() - 30 * 86400000,
    ),
    accounts = Object.fromEntries(rows.map((r) => [r.user_id, r.name]));
  const counts = [
    live.length,
    new Set(live.map((r) => r.user_id)).size,
    history.length,
    history.filter((r) => r.state === 'fail').length,
  ];
  const list = (mode ? history : live)
    .filter(
      (r) =>
        (!person || r.user_id === person) &&
        (!kind || type(r) === kind) &&
        (!status || r.state === status) &&
        [r.name, r.device, r.login_ip, devices[type(r)]]
          .join(' ')
          .toLowerCase()
          .includes(query),
    )
    .sort((a, b) =>
      card === 1
        ? a.name.localeCompare(b.name, 'vi')
        : !mode && a.current !== b.current
          ? Number(b.current) - Number(a.current)
          : Date.parse(b.created_at) - Date.parse(a.created_at),
    );
  function reset(i: number) {
    highlight(i);
    tab(i > 1 ? 1 : 0);
    account('');
    category('');
    result(i === 3 ? 'fail' : '');
  }
  function open(r: Row | 'others', action = false) {
    choose(r);
    ask(action);
    fail('');
    dialog.current?.showModal();
  }
  async function revoke() {
    if (!selected || busy) return;
    wait(true);
    try {
      const res = await fetch(api, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selected === 'others' ? 'others' : selected.id,
        }),
      });
      if (!res.ok) throw Error();
      const d = await res.json();
      tell('Đã đăng xuất ' + d.count + ' phiên.');
      dialog.current?.close();
    } catch {
      fail('Không thể thu hồi. Phiên có thể đã kết thúc.');
    } finally {
      await load();
      wait(false);
    }
  }
  return (
    <main id="reports" className="orders24 sessions34">
      <div className="title">
        <div>
          <h1>Phiên đăng nhập</h1>
          <p>
            Kiểm tra thiết bị và quản lý quyền truy cập của các quản trị viên.
          </p>
        </div>
        <button
          disabled={!mine.length}
          className="end34"
          onClick={() => open('others', true)}
        >
          <Icon n="logout34" />
          Đăng xuất các thiết bị khác
        </button>
      </div>
      <div className="rack">
        {(
          [
            ['Phiên hoạt động', 'trend23', '#00856b', 'Trên tất cả thiết bị'],
            ['Quản trị viên', 'users', '#296cd9', 'Có phiên hoạt động'],
            ['Lượt đăng nhập', 'history30', '#7953dc', 'Trong 30 ngày qua'],
            ['Đăng nhập lỗi', 'shield', '#c92b49', 'Trong 30 ngày qua'],
          ] as const
        ).map(([label, icon, color, hint], i) => (
          <section
            role="button"
            tabIndex={0}
            key={label}
            aria-pressed={card === i}
            className={card === i ? 'picked' : ''}
            style={{ '--t': color } as CSSProperties}
            onClick={() => reset(i)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                reset(i);
              }
            }}
          >
            <div className="k">
              <i>
                <Icon n={icon} />
              </i>
              {label}
            </div>
            <strong>{data ? counts[i] : '—'}</strong>
            <small>{hint}</small>
          </section>
        ))}
      </div>
      <Mfa reload={load} />
      <TrustedDevices />
      <Policy reload={load} />
      <Protection />
      {me && (
        <section className="current34">
          {device(me)}
          <div>
            <h2>
              Thiết bị hiện tại　
              <span className="pill34 active">{me.name}</span>
            </h2>
            <p>
              {me.device || missing}　｜　{me.login_ip || 'Chưa ghi nhận IP'}
              　｜　Đăng nhập lúc {time(me.created_at)}
            </p>
          </div>
          <button className="btn" onClick={() => open(me)}>
            <Icon n="eye" />
            Xem chi tiết
          </button>
        </section>
      )}
      <section>
        <div className="r23">
          <div className="tabs24">
            {['Phiên hoạt động', 'Lịch sử đăng nhập'].map((t, i) => (
              <button
                key={t}
                className={mode === i ? 'sel24' : ''}
                onClick={() => reset(i * 2)}
              >
                {t}
              </button>
            ))}
          </div>
          <div className="tools34">
            <Pick
              value={person}
              items={{ '': 'Tài khoản', ...accounts }}
              onPick={account}
            />
            <Pick
              value={kind}
              items={{ '': 'Thiết bị', ...devices }}
              onPick={category}
            />
            {!!mode && (
              <Pick
                value={status}
                items={{ '': 'Trạng thái', ...labels }}
                onPick={(v) => {
                  result(v);
                  highlight(v === 'fail' ? 3 : 2);
                }}
              />
            )}
          </div>
        </div>
        <div className="wrap34">
          <table>
            <thead>
              <tr>
                {[
                  'Tài khoản',
                  'Thiết bị',
                  'Địa chỉ IP',
                  'Đăng nhập',
                  mode ? 'Phương thức' : 'Hoạt động cuối',
                  'Trạng thái',
                  'Thao tác',
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id}>
                  <td>
                    <div className="flex34">
                      <span className="avatar34">
                        {r.name
                          .split(' ')
                          .map((n) => n[0])
                          .slice(-2)
                          .join('')
                          .toUpperCase()}
                      </span>
                      <div>
                        <b>{r.name}</b>
                        <small>Quản trị viên</small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="flex34">
                      {device(r)}
                      <div>
                        <b>{r.device?.split(' · ')[0] || missing}</b>
                        <small>
                          {r.device?.split(' · ')[1] || devices[type(r)]}
                        </small>
                      </div>
                    </div>
                  </td>
                  <td>{r.login_ip || missing}</td>
                  <td>{time(r.created_at)}</td>
                  <td>
                    {mode
                      ? methods[r.login_method || ''] || missing
                      : time(r.last_active_at)}
                  </td>
                  <td>{badge(r)}</td>
                  <td>
                    <div className="flex34">
                      <button
                        className="eye24"
                        title="Xem chi tiết"
                        onClick={() => open(r)}
                      >
                        <Icon n="eye" />
                      </button>
                      {!r.current && r.state === 'active' && (
                        <button
                          className="eye24 red34"
                          title="Đăng xuất từ xa"
                          onClick={() => open(r, true)}
                        >
                          <Icon n="logout34" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!list.length && (
            <p>{data ? 'Không có kết quả phù hợp.' : 'Đang tải…'}</p>
          )}
        </div>
        <div className="r23">
          <small>{list.length} kết quả · Giờ Việt Nam</small>
          <button
            className="filter24"
            onClick={() => {
              reset(mode * 2);
              search('');
              const el = document.querySelector<HTMLInputElement>(
                '#admin14 header input',
              );
              if (el) el.value = '';
            }}
          >
            <Icon n="reset" />
            Đặt lại bộ lọc
          </button>
        </div>
      </section>
      <p className="footer34" role="status">
        {error ||
          notice ||
          'IP có thể là địa chỉ máy chủ trung gian. Hoạt động cuối ghi nhận yêu cầu API, kể cả cập nhật tự động.'}
      </p>
      <dialog id="review34" ref={dialog}>
        <div className="pair34">
          <h2>{confirm ? 'Xác nhận đăng xuất' : 'Chi tiết đăng nhập'}</h2>
          <button
            className="round"
            aria-label="Đóng"
            onClick={() => dialog.current?.close()}
          >
            <Icon n="close" />
          </button>
        </div>
        {selected &&
          (confirm ? (
            <>
              <p>
                {selected === 'others'
                  ? 'Đăng xuất tất cả phiên khác của bạn?'
                  : 'Đăng xuất phiên của ' + selected.name + '?'}
              </p>
              {(selected === 'others' ? mine : [selected]).map((r) => (
                <div className="user34" key={r.id}>
                  <b>{r.device || missing}</b>
                  <small>
                    {r.login_ip || missing} · {time(r.created_at)}
                  </small>
                </div>
              ))}
              <p className="warn34">
                Thiết bị được chọn sẽ cần đăng nhập lại. Phiên hiện tại vẫn được
                giữ.
              </p>
              <div className="tools34">
                <button className="btn" onClick={() => dialog.current?.close()}>
                  Hủy
                </button>
                <button className="end34" disabled={busy} onClick={revoke}>
                  Xác nhận đăng xuất
                </button>
              </div>
            </>
          ) : (
            selected !== 'others' && (
              <>
                <div className="user34 flex34">
                  {device(selected)}
                  <b>{selected.name}</b>
                  {badge(selected)}
                </div>
                <dl>
                  {Object.entries({
                    'Thiết bị': devices[type(selected)],
                    'Trình duyệt': selected.device,
                    'IP đăng nhập': selected.login_ip,
                    'Thời điểm': time(selected.created_at),
                    'Phương thức': methods[selected.login_method || ''],
                    ...(selected.state === 'fail'
                      ? { 'Kết quả': 'Xác thực thất bại' }
                      : {
                          'Hoạt động cuối': time(selected.last_active_at),
                          'Hết hạn': time(selected.expires_at),
                          ...(selected.revoked_at
                            ? { 'Đã đăng xuất': time(selected.revoked_at) }
                            : {}),
                        }),
                  }).map(([k, v]) => (
                    <div key={k} style={{ display: 'contents' }}>
                      <dt>{k}</dt>
                      <dd>{v || missing}</dd>
                    </div>
                  ))}
                </dl>
                {!selected.current && selected.state === 'active' && (
                  <button className="end34" onClick={() => ask(true)}>
                    Đăng xuất từ xa
                  </button>
                )}
              </>
            )
          ))}
        {error && <p role="alert">{error}</p>}
      </dialog>
    </main>
  );
}
