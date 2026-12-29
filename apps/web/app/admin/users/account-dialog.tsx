import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  users,
  roles,
  statuses,
  state,
  date,
  type Account,
  type Role,
} from './client';
import { Icon } from '../icons';
export function Face({ user: u }: { user: Account }) {
  return (
    <div className={'face t' + (parseInt(u.id[0], 16) % 6)}>
      {u.name
        .trim()
        .split(/\s+/)
        .slice(-2)
        .map((v) => v[0])
        .join('')
        .toUpperCase()}
    </div>
  );
}
export function Pill({ user: u }: { user: Account }) {
  return (
    <div className={'status s' + (u.locked ? 2 : u.verified ? 0 : 1)}>
      {statuses[state(u)]}
    </div>
  );
}
export type Mode =
  'view' | 'more' | 'edit' | 'add' | 'roles' | 'lock' | 'unlock';
const titles = {
  view: 'Chi tiết tài khoản',
  more: 'Thao tác',
  edit: 'Chỉnh sửa tài khoản',
  add: 'Thêm tài khoản',
  roles: 'Phân quyền',
  lock: 'Khóa tài khoản',
  unlock: 'Mở khóa tài khoản',
};
export function AccountDialog({
  user: u,
  me,
  initial,
  close,
  saved,
}: {
  user?: Account;
  me: string;
  initial: Mode;
  close: () => void;
  saved: (msg: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, go] = useState(initial),
    [error, fail] = useState(''),
    [busy, wait] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const self = u?.id === me,
    action = u?.locked ? 'unlock' : 'lock';
  const choose = (m: Mode) => {
    fail('');
    go(m);
  };
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget),
      data = Object.fromEntries(form.entries()),
      selected = form.getAll('roles');
    if ((mode === 'roles' || mode === 'add') && !selected.length)
      return fail('Chọn ít nhất một vai trò.');
    if (mode === 'roles' && self && !selected.includes('admin'))
      return fail('Bạn cần giữ quyền quản trị của mình.');
    const body =
      mode === 'add'
        ? { ...data, roles: selected }
        : mode === 'roles'
          ? { action: mode, roles: selected }
          : { action: mode, ...data };
    wait(true);
    fail('');
    try {
      await users('', u ? 'PATCH' : 'POST', body, u?.id);
      if (
        self &&
        (mode === 'roles' ||
          (mode === 'edit' &&
            String(data.email).trim().toLowerCase() !== u?.email))
      ) {
        location.replace('/login');
        return;
      }
      saved(titles[mode] + ' thành công.');
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  function actions() {
    return (
      <>
        <button className="btn solid" onClick={() => choose('roles')}>
          <Icon n="shield" />
          Phân quyền
        </button>
        <button className="btn white" onClick={() => choose('edit')}>
          <Icon n="edit" />
          Chỉnh sửa thông tin
        </button>
        {!self && (
          <button className="btn red" onClick={() => choose(action)}>
            <Icon n="lock" />
            {titles[action]}
          </button>
        )}
      </>
    );
  }
  return (
    <dialog
      ref={dialog}
      className={mode === 'view' ? 'drawer' : ''}
      aria-label={titles[mode]}
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
      onClose={close}
    >
      <div className="row14">
        <h2>{titles[mode]}</h2>
        <button disabled={busy} aria-label="Đóng" onClick={close}>
          <Icon n="close" />
        </button>
      </div>
      {u && mode === 'view' ? (
        <>
          <div className="profile">
            <Face user={u} />
            <h2>{u.name}</h2>
            <small>{u.email}</small>
            <Pill user={u} />
          </div>
          <h3>Thông tin chung</h3>
          {Object.entries({
            'Mã tài khoản': u.code,
            'Vai trò': u.roles.map((r) => roles[r]).join(', '),
            Email: u.verified ? 'Đã xác minh' : 'Chưa xác minh',
            'Ngày tham gia': date(u.created),
            'Đăng nhập cuối': u.last
              ? new Date(u.last).toLocaleString('vi-VN', {
                  timeZone: 'Asia/Ho_Chi_Minh',
                })
              : 'Chưa đăng nhập',
            ...(u.reason ? { 'Lý do khóa': u.reason } : {}),
          }).map(([label, text]) => (
            <div className="pair" key={label}>
              <span>{label}</span>
              <b>{text}</b>
            </div>
          ))}
          <div className="info">
            <div className="pair">
              <span>Khóa học đã ghi danh</span>
              <b>{u.courses}</b>
            </div>
            <div className="pair">
              <span>Lượt làm bài thi</span>
              <b>{u.tests}</b>
            </div>
          </div>
          {actions()}
        </>
      ) : mode === 'more' ? (
        <div className="more14">
          <p>{u?.name}</p>
          <button className="btn white" onClick={() => choose('view')}>
            <Icon n="eye" />
            Xem chi tiết
          </button>
          {actions()}
        </div>
      ) : (
        <form key={mode} className="form" onSubmit={submit}>
          {u && (
            <p>
              {u.name} · {u.code}
            </p>
          )}
          {(mode === 'add' || mode === 'edit') && (
            <>
              <label>
                Họ và tên
                <input
                  name="displayName"
                  defaultValue={u?.name}
                  required
                  minLength={2}
                  maxLength={80}
                />
              </label>
              <label>
                Email
                <input
                  type="email"
                  name="email"
                  readOnly={u?.social}
                  defaultValue={u?.email}
                  required
                  maxLength={254}
                  autoComplete="off"
                />
              </label>
              {mode === 'add' ? (
                <label>
                  Mật khẩu ban đầu
                  <input
                    name="password"
                    type="password"
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    required
                    placeholder="Tối thiểu 8 ký tự"
                  />
                </label>
              ) : (
                <p>
                  {u?.social
                    ? 'Email liên kết Google hoặc Facebook nên không thể sửa tại đây.'
                    : 'Đổi email sẽ đăng xuất các phiên và yêu cầu xác minh lại địa chỉ mới.'}
                </p>
              )}
            </>
          )}
          {(mode === 'roles' || mode === 'add') && (
            <>
              <label>Vai trò</label>
              {(Object.keys(roles) as Role[]).map((r) => (
                <label className="choice" key={r}>
                  <input
                    type="checkbox"
                    name="roles"
                    value={r}
                    defaultChecked={u ? u.roles.includes(r) : r === 'student'}
                  />
                  {roles[r]}
                </label>
              ))}
              <p>
                {mode === 'roles'
                  ? 'Lưu vai trò sẽ đăng xuất tài khoản trên mọi thiết bị.'
                  : 'Tài khoản mới có thể xác minh email trong Cài đặt.'}{' '}
                Quản trị viên có quyền quản lý tài khoản khác.
              </p>
            </>
          )}
          {mode === 'lock' && (
            <>
              <p>
                Tài khoản sẽ bị đăng xuất trên mọi thiết bị và không thể đăng
                nhập đến khi mở khóa.
              </p>
              <label>
                Lý do khóa
                <input
                  name="reason"
                  required
                  maxLength={500}
                  placeholder="Nhập lý do…"
                />
              </label>
            </>
          )}
          {mode === 'unlock' && <p>Cho phép tài khoản đăng nhập trở lại?</p>}
          {error && <p role="alert">{error}</p>}
          <div className="end">
            <button
              className="btn"
              type="button"
              disabled={busy}
              onClick={close}
            >
              Hủy
            </button>
            <button
              disabled={busy}
              className={'btn solid ' + (mode === 'lock' ? 'red' : '')}
            >
              {busy
                ? 'Đang lưu…'
                : mode === 'add'
                  ? 'Tạo tài khoản'
                  : mode === 'lock' || mode === 'unlock'
                    ? titles[mode]
                    : 'Lưu thay đổi'}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
