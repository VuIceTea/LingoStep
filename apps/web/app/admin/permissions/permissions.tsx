'use client';
import { useState, useEffect, useRef, type CSSProperties } from 'react';
import { Icon, type SymbolName } from '../icons';
import './permissions.css';
const path = '/api/auth/admin-permissions';
const names = { admin: 'Admin', teacher: 'Giáo viên', student: 'Học viên' };
type Role = keyof typeof names;
const roles = Object.keys(names) as Role[];
type Change = { key: string; role: Role; enabled: boolean };
type Grants = Record<Role, string[]>;
type Data = {
  revision: number;
  grants: Grants;
  groups: {
    name: string;
    icon: SymbolName;
    items: {
      key: string;
      label: string;
      desc: string;
      roles: Role[];
      risk: boolean;
      fixed: boolean;
    }[];
  }[];
  members: { role: Role; user: { display_name: string; id: string } }[];
  history: {
    id: number;
    created_at: string;
    name: string;
    changes: Change[];
  }[];
};
export default function Permissions() {
  const [data, set] = useState<Data>(),
    [draft, edit] = useState<Grants>(),
    [role, pick] = useState<Role>('admin'),
    [index, select] = useState(0),
    [filter, change] = useState(0),
    [q, search] = useState(''),
    [error, fail] = useState(''),
    [busy, wait] = useState(false),
    [notice, tell] = useState(''),
    [mode, show] = useState<'members' | 'history' | 'save'>();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const ac = new AbortController();
    fetch(path, { cache: 'no-store', signal: ac.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const d = await r.json();
        if (!ac.signal.aborted) {
          set(d);
          edit(d.grants);
        }
      })
      .catch(() => {
        if (!ac.signal.aborted)
          fail('Không thể tải quyền. Vui lòng kiểm tra tài khoản và tải lại.');
      });
    return () => ac.abort();
  }, []);
  useEffect(() => {
    if (mode) dialog.current?.showModal();
    else dialog.current?.close();
  }, [mode]);
  if (!data || !draft)
    return (
      <main>
        <p>{error || 'Đang tải quyền…'}</p>
      </main>
    );
  const { groups, members, history, grants, revision } = data;
  const group = groups[index],
    items = groups.flatMap((g) => g.items);
  const changes = roles.flatMap((role) =>
    items.flatMap(({ key }) => {
      const enabled = draft[role].includes(key);
      return enabled !== grants[role].includes(key)
        ? [{ role, key, enabled }]
        : [];
    }),
  );
  const visible = group.items.filter(
    (x) =>
      (!filter || draft[role].includes(x.key) === (filter === 1)) &&
      (x.label + ' ' + x.desc).toLowerCase().includes(q.toLowerCase().trim()),
  );
  function reset() {
    change(0);
    search('');
  }
  async function save() {
    wait(true);
    fail('');
    try {
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision, changes }),
      });
      if (!res.ok) {
        fail(
          res.status === 409
            ? 'Quyền đã thay đổi ở phiên khác. Hãy tải lại trang.'
            : 'Không thể lưu các quyền này.',
        );
        return;
      }
      const d = await res.json();
      set(d);
      edit(d.grants);
      tell('Đã lưu phân quyền.');
      show(undefined);
    } catch {
      fail('Mất kết nối. Tải lại trang để kiểm tra kết quả.');
    } finally {
      wait(false);
    }
  }
  function summary(list: Change[]) {
    return list.map((c) => (
      <div className="change20" key={c.key + c.role}>
        <small>
          {names[c.role]} ·{' '}
          {groups.find((g) => g.items.some((x) => x.key === c.key))?.name}
        </small>
        <div className="flex20 between20">
          <b>{items.find((x) => x.key === c.key)?.label || c.key}</b>
          <span className={c.enabled ? 'good20' : 'red20'}>
            {c.enabled ? 'Cấp quyền' : 'Thu hồi'}
          </span>
        </div>
      </div>
    ));
  }
  return (
    <main id="roles20">
      <div className="title">
        <div>
          <h1>Vai trò và phân quyền</h1>
          <p>
            Quản lý quyền truy cập và thao tác của từng vai trò trên LingoStep.
          </p>
        </div>
        <div className="flex20">
          <button
            className="btn white"
            disabled={!grants.admin.includes('audit')}
            onClick={() => show('history')}
          >
            <Icon n="test" />
            Nhật ký
          </button>
          <button className="btn solid" onClick={() => show('save')}>
            <Icon n="shield" />
            Lưu thay đổi
          </button>
        </div>
      </div>
      <div className="rolegrid">
        {roles.map((r, i) => (
          <button
            key={r}
            className="box rolecard"
            aria-pressed={role === r}
            style={
              {
                '--bg': ['#cbf1e5', '#eee9ff', '#e3efff'][i],
                '--ink': ['#00745d', '#7045cd', '#245eba'][i],
              } as CSSProperties
            }
            onClick={() => {
              pick(r);
              reset();
            }}
          >
            <span className="symbol20">
              <Icon n={(['shield', 'book', 'users'] as const)[i]} />
            </span>
            <div>
              <b>{names[r]}</b>
              <small>
                {members
                  .filter((x) => x.role === r)
                  .length.toLocaleString('vi-VN')}{' '}
                tài khoản
              </small>
            </div>
            <em>{draft[r].length} quyền</em>
          </button>
        ))}
      </div>
      <div className="grid20">
        <div>
          <section className="box side20">
            <h2>Nhóm quyền</h2>
            <div id="categories20">
              {groups.map((g, i) => (
                <button
                  key={g.name}
                  className={'cat20 ' + (i === index ? 'active' : '')}
                  aria-pressed={i === index}
                  onClick={() => {
                    select(i);
                    reset();
                  }}
                >
                  <Icon n={g.icon} />
                  {g.name}
                  <span>
                    {g.items.filter((x) => draft[role].includes(x.key)).length}/
                    {g.items.length}
                  </span>
                </button>
              ))}
            </div>
          </section>
          <p className="tip20">
            Tài khoản có nhiều vai trò được hưởng quyền của từng vai trò. Quyền
            được bảo vệ không thể chỉnh sửa.
          </p>
        </div>
        <section className="box body20">
          <div className="flex20 between20">
            <div>
              <h2>
                {group.name} · {names[role]}
              </h2>
              <small>
                {role === 'teacher'
                  ? 'Quyền khóa học chỉ áp dụng trong phạm vi được phân công. Cần quyền xem để mở trang quản lý.'
                  : role === 'admin'
                    ? 'Phạm vi · Toàn hệ thống'
                    : 'Phạm vi · Cá nhân và nội dung được chia sẻ'}
              </small>
            </div>
            <button className="link" onClick={() => show('members')}>
              <Icon n="users" />
              Xem tài khoản
            </button>
          </div>
          <div className="flex20 between20 tools20">
            <label className="search">
              <Icon n="search" />
              <input
                type="search"
                placeholder="Tìm quyền trong nhóm…"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <div className="seg20">
              {['Tất cả', 'Đã bật', 'Đã tắt'].map((s, i) => (
                <button
                  key={s}
                  className={i === filter ? 'active' : ''}
                  onClick={() => change(i)}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div className="group20">
            <span>Quyền thao tác</span>
            <span>Cho phép</span>
          </div>
          {visible.map((x) => {
            const enabled = draft[role].includes(x.key),
              disabled = x.fixed || !x.roles.includes(role);
            return (
              <div className="perm20" key={x.key}>
                <div>
                  <b>{x.label}</b>
                  {(disabled || x.risk) && (
                    <span className="warn20">
                      {disabled
                        ? enabled
                          ? 'Được bảo vệ'
                          : 'Ngoài phạm vi'
                        : 'Nhạy cảm'}
                    </span>
                  )}
                  <small>
                    {role === 'student' && x.key === 'media.read'
                      ? 'Mở video và tài liệu thuộc bài học được phép truy cập.'
                      : x.desc}
                  </small>
                </div>
                <button
                  className="sw20"
                  role="switch"
                  disabled={disabled}
                  aria-label={x.label}
                  aria-checked={enabled}
                  onClick={() => {
                    edit({
                      ...draft,
                      [role]: enabled
                        ? draft[role].filter((k) => k !== x.key)
                        : [...draft[role], x.key],
                    });
                    tell('');
                  }}
                />
              </div>
            );
          })}
          {!visible.length && <p>Không có quyền phù hợp.</p>}
          <div className="flex20 between20 end20">
            <span role="status">
              {changes.length
                ? changes.length + ' thay đổi chưa lưu'
                : notice || 'Không có thay đổi chưa lưu'}
            </span>
            <button
              className="link"
              onClick={() => {
                edit(grants);
                tell('');
              }}
            >
              <Icon n="reset" />
              Hoàn tác
            </button>
          </div>
        </section>
      </div>
      <dialog
        id="review20"
        ref={dialog}
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) show(undefined);
        }}
      >
        <div className="flex20 between20">
          <h2>
            {mode === 'history'
              ? 'Nhật ký phân quyền'
              : mode === 'members'
                ? 'Tài khoản · ' + names[role]
                : 'Xác nhận thay đổi quyền'}
          </h2>
          <button
            className="round quiet"
            aria-label="Đóng"
            disabled={busy}
            onClick={() => show(undefined)}
          >
            <Icon n="close" />
          </button>
        </div>
        {mode === 'members' &&
          (members.some((x) => x.role === role) ? (
            members
              .filter((x) => x.role === role)
              .map(({ user: u }) => (
                <div className="change20 flex20 between20" key={u.id}>
                  <b>{u.display_name}</b>
                  <span className="good20">{names[role]}</span>
                </div>
              ))
          ) : (
            <p>Chưa có tài khoản.</p>
          ))}
        {mode === 'history' &&
          (history.length ? (
            history.map((x) => (
              <section key={x.id}>
                <p>
                  {x.name} · {new Date(x.created_at).toLocaleString('vi-VN')}
                </p>
                {summary(x.changes)}
              </section>
            ))
          ) : (
            <p>Chưa có thay đổi.</p>
          ))}
        {mode === 'save' &&
          (changes.length ? (
            <>
              {summary(changes)}
              {changes.some(
                (c) => c.enabled && items.find((x) => x.key === c.key)?.risk,
              ) && (
                <p className="warn20">
                  Bạn đang cấp quyền nhạy cảm trên toàn hệ thống. Hãy kiểm tra
                  kỹ vai trò nhận quyền.
                </p>
              )}
              <div className="flex20 foot20">
                <button
                  className="btn white"
                  disabled={busy}
                  onClick={() => show(undefined)}
                >
                  Quay lại
                </button>
                <button className="btn solid" disabled={busy} onClick={save}>
                  Xác nhận lưu
                </button>
              </div>
            </>
          ) : (
            <p>Bạn chưa thay đổi quyền nào.</p>
          ))}
        {error && <p role="alert">{error}</p>}
      </dialog>
    </main>
  );
}
