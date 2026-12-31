'use client';
import { useState, useEffect, useRef, type CSSProperties } from 'react';
import { Icon } from '../icons';
import { Dropdown } from '../question-bank/dropdown';
import '../question-bank/bank.css';
import '../permissions/permissions.css';
import '../assignments/assignments.css';
import './enrollments.css';
const path = '/api/auth/admin-enrollments';
const states: Record<string, string> = {
  active: 'Đang học',
  completed: 'Hoàn thành',
  cancelled: 'Đã hủy',
};
const actions: Record<string, string> = {
  enroll: 'Ghi danh',
  restore: 'Ghi danh lại',
  cancel: 'Hủy ghi danh',
};
type Student = {
  id: string;
  display_name: string;
  email: string;
  status: string;
};
type Course = {
  id: string;
  title: string;
  total: number;
  required: number;
  open: boolean;
};
type Row = {
  id: string;
  course_id: string;
  user: Student;
  status: string;
  done: number;
  enrolled_at: string;
  updated_at: string;
};
type Data = {
  courses: Course[];
  students: Student[];
  rows: Row[];
  history: {
    id: number;
    actor: string;
    student: string;
    course: string;
    created_at: string;
    action: string;
  }[];
};
type Detail = {
  last: string | null;
  lessons: {
    id: string;
    title: string;
    is_required: boolean;
    progress: { status: string; completed_at: string | null } | null;
  }[];
};
type Mode = 'add' | 'detail' | 'cancel' | 'restore' | 'history';
const date = (s: string) => new Date(s).toLocaleDateString('vi-VN');
const matches = (u: Student, q: string) =>
  (u.display_name + ' ' + u.email)
    .toLowerCase()
    .includes(q.trim().toLowerCase());
const total = (c: Course) => c.required || c.total;
const percent = (r: Row, c: Course) =>
  total(c) ? Math.floor((100 * r.done) / total(c)) : 0;
function Avatar({ u }: { u: Student }) {
  const i = u.id.charCodeAt(0) % 4;
  return (
    <>
      <span
        className="avatar21"
        style={{
          background: ['#eee9ff', '#e1f3ff', '#fff0db', '#e0f7ef'][i],
          color: ['#7045c0', '#2465ad', '#985000', '#00765f'][i],
        }}
      >
        {u.display_name
          .split(' ')
          .slice(-2)
          .map((x) => x[0])
          .join('')}
      </span>
      <div>
        <b>{u.display_name}</b>
        <small>{u.email}</small>
      </div>
    </>
  );
}
function Tag({ s }: { s: string }) {
  return (
    <span
      className={s === 'cancelled' ? 'red20' : 'good20'}
      style={s === 'active' ? { background: '#e7f0ff', color: '#245da1' } : {}}
    >
      {states[s]}
    </span>
  );
}
function Meter({ p }: { p: number }) {
  return (
    <span className="meter22">
      <i style={{ width: p + '%' }} />
    </span>
  );
}
async function load(signal?: AbortSignal): Promise<Data> {
  const r = await fetch(path, { cache: 'no-store', signal });
  if (!r.ok)
    throw Error(
      r.status === 403
        ? 'Bạn chưa được cấp quyền quản lý ghi danh.'
        : 'Không thể tải danh sách ghi danh.',
    );
  return r.json();
}
export default function Enrollments() {
  const [data, set] = useState<Data>(),
    [id, select] = useState(''),
    [cq, find] = useState(''),
    [q, search] = useState(''),
    [status, filter] = useState(''),
    [target, choose] = useState(''),
    [picked, pick] = useState<string[]>([]),
    [term, type] = useState(''),
    [mode, view] = useState<Mode>(),
    [row, focus] = useState<Row>(),
    [detail, show] = useState<Detail>(),
    [busy, wait] = useState(false),
    [msg, tell] = useState(''),
    [error, fail] = useState(''),
    [retry, reload] = useState(0),
    [page, go] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const ac = new AbortController();
    load(ac.signal)
      .then((d) => {
        if (!ac.signal.aborted) {
          set(d);
          select((old) =>
            d.courses.some((c) => c.id === old)
              ? old
              : d.courses.find((c) => c.open)?.id || d.courses[0]?.id || '',
          );
          fail('');
        }
      })
      .catch((e) => {
        if (!ac.signal.aborted) fail(e.message);
      });
    return () => ac.abort();
  }, [retry]);
  useEffect(() => {
    if (!mode) {
      dialog.current?.close();
      return;
    }
    dialog.current?.showModal();
    if (dialog.current) dialog.current.scrollTop = 0;
    if (mode !== 'detail' || !row) return;
    const ac = new AbortController();
    fetch(path + '?id=' + row.id, { cache: 'no-store', signal: ac.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const d = await r.json();
        if (!ac.signal.aborted) show(d);
      })
      .catch(() => {
        if (!ac.signal.aborted) fail('Không tải được tiến độ học viên.');
      });
    return () => ac.abort();
  }, [mode, row]);
  const retryButton = (
    <button className="link" onClick={() => reload((x) => x + 1)}>
      Tải lại
    </button>
  );
  if (!data)
    return (
      <main>
        <p>
          {error || 'Đang tải ghi danh…'} {error && retryButton}
        </p>
      </main>
    );
  const { rows, courses, students, history } = data,
    c = courses.find((v) => v.id === id),
    options = Object.fromEntries(
      courses.filter((v) => v.open).map((v) => [v.id, v.title]),
    ),
    visible = courses.filter((v) =>
      v.title.toLowerCase().includes(cq.trim().toLowerCase()),
    ),
    inCourse = rows.filter((r) => r.course_id === id),
    list = inCourse.filter(
      (r) => (!status || status === r.status) && matches(r.user, q),
    ),
    current = new Map(
      rows
        .filter((r) => r.course_id === target)
        .map((r) => [r.user.id, r.status]),
    ),
    candidates = students.filter((u) => matches(u, term));
  const active = rows.filter((r) => r.status !== 'cancelled');
  const counts = new Map<string, number>();
  for (const x of active)
    counts.set(x.course_id, (counts.get(x.course_id) || 0) + 1);
  function reset() {
    search('');
    filter('');
    go(0);
  }
  function open(m: Mode, x?: Row) {
    fail('');
    focus(x);
    show(undefined);
    view(m);
  }
  function start(v: string) {
    choose(v);
    pick([]);
    type('');
    open('add');
  }
  function close() {
    if (!busy) {
      view(undefined);
      fail('');
    }
  }
  async function save() {
    if (busy || !mode) return;
    wait(true);
    fail('');
    tell('');
    const action = mode === 'add' ? 'enroll' : mode;
    const course = mode === 'add' ? target : id;
    try {
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          action === 'cancel'
            ? { action, id: row?.id, updated: row?.updated_at }
            : {
                action: 'enroll',
                course,
                students: mode === 'add' ? picked : [row?.user.id],
              },
        ),
      });
      if (!res.ok) {
        fail(
          res.status === 409
            ? 'Ghi danh đã thay đổi hoặc bị trùng. Đóng và tải lại danh sách.'
            : res.status === 403
              ? 'Bạn không có quyền ghi danh.'
              : 'Kiểm tra trạng thái khóa học và tài khoản học viên.',
        );
        reload((x) => x + 1);
        return;
      }
      const d = await load();
      set(d);
      find('');
      select(course);
      reset();
      view(undefined);
      tell(
        actions[action] +
          ' thành công · ' +
          (mode === 'add'
            ? picked.length + ' học viên'
            : row?.user.display_name),
      );
    } catch {
      fail('Không xác nhận được kết quả. Vui lòng tải lại danh sách.');
    } finally {
      wait(false);
    }
  }
  const titles = {
    add: 'Thêm học viên',
    detail: 'Tiến độ học tập',
    cancel: 'Hủy ghi danh?',
    restore: 'Ghi danh lại?',
    history: 'Nhật ký ghi danh',
  };
  const add = () => start(c?.open ? id : Object.keys(options)[0]);
  return (
    <main id="roles20" className="assign21 enroll22">
      <div className="title">
        <div>
          <h1>Quản lý ghi danh</h1>
          <p>
            Thêm học viên vào khóa học, quản lý quyền truy cập và theo dõi tiến
            độ.
          </p>
        </div>
        <div className="flex20">
          <button className="btn white" onClick={() => open('history')}>
            <Icon n="test" />
            Nhật ký
          </button>
          <button
            className="btn solid"
            disabled={!Object.keys(options).length}
            onClick={add}
          >
            <Icon n="users" />
            Thêm học viên
          </button>
        </div>
      </div>
      <div className="rolegrid">
        {['Ghi danh còn hiệu lực', 'Đang học', 'Hoàn thành'].map((n, i) => (
          <div
            key={n}
            className="box rolecard"
            style={
              {
                '--bg': ['#dcf8ef', '#eee9ff', '#e5f2ff'][i],
                '--ink': ['#008269', '#7145c8', '#2165ba'][i],
              } as CSSProperties
            }
          >
            <span className="symbol20">
              <Icon n={(['users', 'book', 'award'] as const)[i]} />
            </span>
            <div>
              <small>{n}</small>
              <b>
                {(i
                  ? active.filter(
                      (r) => r.status === (i === 1 ? 'active' : 'completed'),
                    ).length
                  : active.length
                ).toLocaleString('vi-VN')}
              </b>
            </div>
          </div>
        ))}
      </div>
      <div className="grid20">
        <section className="box side20">
          <h2>Danh sách khóa học</h2>
          <label className="search">
            <Icon n="search" />
            <input
              type="search"
              placeholder="Tìm khóa học…"
              value={cq}
              onChange={(e) => find(e.target.value)}
            />
          </label>
          <div id="categories20">
            {visible.map((v) => (
              <button
                key={v.id}
                className={'cat20 ' + (id === v.id ? 'active' : '')}
                aria-pressed={id === v.id}
                onClick={() => {
                  select(v.id);
                  reset();
                  tell('');
                }}
              >
                <span className="book21">
                  <Icon n="book" />
                </span>
                <div>
                  <b>{v.title}</b>
                  <small>
                    {counts.get(v.id) || 0} học viên · {v.total} bài
                    {!v.open && ' · Đóng'}
                  </small>
                </div>
                <span>
                  <Icon n="down" />
                </span>
              </button>
            ))}
            {!visible.length && <p>Không tìm thấy khóa học.</p>}
          </div>
        </section>
        <section className="box body20">
          {c ? (
            <>
              <div className="flex20 between20">
                <div>
                  <h2>{c.title}</h2>
                  <small>
                    {counts.get(id) || 0} học viên · {c.total} bài học
                    {c.required > 0 &&
                      ' · Tiến độ tính theo ' + c.required + ' bài bắt buộc'}
                  </small>
                </div>
                {c.open ? (
                  <button className="link" onClick={add}>
                    + Ghi danh
                  </button>
                ) : (
                  <span className="warn20">Chưa mở ghi danh</span>
                )}
              </div>
              <div className="flex20 between20 tools20">
                <label className="search">
                  <Icon n="search" />
                  <input
                    placeholder="Tìm tên hoặc email…"
                    type="search"
                    value={q}
                    onChange={(e) => {
                      search(e.target.value);
                      go(0);
                    }}
                  />
                </label>
                <div className="seg20">
                  {Object.entries({ '': 'Tất cả', ...states }).map(([s, n]) => (
                    <button
                      key={s}
                      className={status === s ? 'active' : ''}
                      onClick={() => {
                        filter(s);
                        go(0);
                      }}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              <div className="r22 head22">
                <span>Học viên</span>
                <span>Tiến độ</span>
                <span>Trạng thái</span>
                <span>Thao tác</span>
              </div>
              {list.slice(page * 15, page * 15 + 15).map((r) => {
                const off = r.status === 'cancelled';
                return (
                  <div className="r22" key={r.id}>
                    <button className="id22" onClick={() => open('detail', r)}>
                      <Avatar u={r.user} />
                    </button>
                    <div>
                      <div className="flex20 between20">
                        <b>{percent(r, c)}%</b>
                        <small>
                          {r.done}/{total(c)} bài
                        </small>
                      </div>
                      <Meter p={percent(r, c)} />
                    </div>
                    <div className="tag22">
                      <Tag s={r.status} />
                    </div>
                    <div className="ops22">
                      <button
                        className="round quiet"
                        title="Xem tiến độ"
                        onClick={() => open('detail', r)}
                      >
                        <Icon n="eye" />
                      </button>
                      <button
                        className={'round quiet ' + (off ? 'restore22' : '')}
                        title={off ? 'Ghi danh lại' : 'Hủy ghi danh'}
                        disabled={
                          off &&
                          (!c.open || !students.some((u) => u.id === r.user.id))
                        }
                        onClick={() => open(off ? 'restore' : 'cancel', r)}
                      >
                        <Icon n={off ? 'reset' : 'close'} />
                      </button>
                    </div>
                  </div>
                );
              })}
              {!list.length && (
                <p style={{ padding: 24, textAlign: 'center' }}>
                  Chưa có học viên phù hợp.
                </p>
              )}
              <div className="flex20 between20 end20">
                <span>
                  {list.length} / {inCourse.length} lượt ghi danh
                </span>
                {list.length > 15 && (
                  <div>
                    <button disabled={!page} onClick={() => go(page - 1)}>
                      ‹
                    </button>{' '}
                    {page + 1} / {Math.ceil(list.length / 15)}{' '}
                    <button
                      disabled={(page + 1) * 15 >= list.length}
                      onClick={() => go(page + 1)}
                    >
                      ›
                    </button>
                  </div>
                )}
                <button className="link" onClick={reset}>
                  <Icon n="reset" />
                  Đặt lại bộ lọc
                </button>
              </div>
              <p id="msg21" role="status">
                {msg}
              </p>
            </>
          ) : (
            <a href="/admin/courses">Tạo khóa học trước khi ghi danh →</a>
          )}
          {error && !mode && (
            <p role="alert">
              {error} {retryButton}
            </p>
          )}
        </section>
      </div>
      <dialog
        id="review21"
        ref={dialog}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
      >
        <div className="flex20 between20">
          <h2>{mode && titles[mode]}</h2>
          <button
            className="round quiet"
            aria-label="Đóng"
            disabled={busy}
            onClick={close}
          >
            <Icon n="close" />
          </button>
        </div>
        {mode === 'add' && (
          <>
            <label>Khóa học</label>
            <Dropdown
              label="Khóa học"
              icon="book"
              value={target}
              options={options}
              change={start}
            />
            <label htmlFor="find22">Chọn học viên</label>
            <input
              className="find22"
              id="find22"
              value={term}
              onChange={(e) => type(e.target.value)}
              placeholder="Tìm theo họ tên hoặc email…"
            />
            <div className="pick22">
              {candidates.map((u) => {
                const st = current.get(u.id),
                  checked = picked.includes(u.id);
                return (
                  <label className="opt21" key={u.id}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={
                        busy ||
                        (!!st && st !== 'cancelled') ||
                        (!checked && picked.length >= 100)
                      }
                      onChange={() =>
                        pick(
                          checked
                            ? picked.filter((t) => t !== u.id)
                            : [...picked, u.id],
                        )
                      }
                    />
                    <span className="id22">
                      <Avatar u={u} />
                    </span>
                    {st && (
                      <small style={{ marginLeft: 'auto' }}>
                        {st === 'cancelled' ? 'Ghi danh lại' : 'Đã ghi danh'}
                      </small>
                    )}
                  </label>
                );
              })}
              {!candidates.length && (
                <p>Không tìm thấy học viên đang hoạt động.</p>
              )}
            </div>
            <p>
              Đã chọn {picked.length}/100 học viên. Ghi danh lại sẽ giữ tiến độ
              cũ.
            </p>
          </>
        )}
        {row && c && (
          <>
            <div className="id22">
              <Avatar u={row.user} />
            </div>
            <div className="summary22">
              <b>{c.title}</b>
              <div className="flex20 between20">
                <strong>{percent(row, c)}%</strong>
                <Tag s={row.status} />
              </div>
              <Meter p={percent(row, c)} />
              <p>
                {row.done} / {total(c)} bài {c.required ? 'bắt buộc ' : ''}đã
                hoàn thành
              </p>
            </div>
            {mode === 'detail' &&
              (detail ? (
                <>
                  <div className="flex20 between20">
                    <span>Ghi danh · {date(row.enrolled_at)}</span>
                    <span>
                      Lần học gần nhất ·{' '}
                      {detail.last ? date(detail.last) : 'Chưa học'}
                    </span>
                  </div>
                  <h3 style={{ marginTop: 22 }}>Tiến độ từng bài</h3>
                  {detail.lessons.map((l, i) => (
                    <div key={l.id} className="stage22 flex20 between20">
                      <b>
                        {i + 1}. {l.title}
                        {l.is_required ? ' · Bắt buộc' : ''}
                      </b>
                      <span
                        className={
                          l.progress?.status === 'completed'
                            ? 'good20'
                            : 'warn20'
                        }
                      >
                        {l.progress?.status === 'completed'
                          ? 'Hoàn thành' +
                            (l.progress.completed_at
                              ? ' · ' + date(l.progress.completed_at)
                              : '')
                          : l.progress
                            ? 'Đang học'
                            : 'Chưa học'}
                      </span>
                    </div>
                  ))}
                  {!detail.lessons.length && <p>Khóa học chưa có bài học.</p>}
                </>
              ) : (
                !error && <p>Đang tải tiến độ…</p>
              ))}
            {mode === 'cancel' && (
              <p>
                Học viên sẽ mất quyền truy cập khóa học này. Tiến độ được giữ
                lại và các khóa học khác không bị ảnh hưởng.
              </p>
            )}
            {mode === 'restore' && (
              <p>Học viên sẽ tiếp tục học với tiến độ đã lưu.</p>
            )}
          </>
        )}
        {mode === 'history' &&
          (history.length ? (
            history.map((h) => (
              <div key={h.id} className="change21">
                <small>
                  {h.actor} · {new Date(h.created_at).toLocaleString('vi-VN')}
                </small>
                <b>
                  {actions[h.action]} · {h.student}
                </b>
                <br />
                {h.course}
              </div>
            ))
          ) : (
            <p>Chưa có thao tác ghi danh từ Admin.</p>
          ))}
        {error && <p role="alert">{error}</p>}
        <div className="foot16">
          <button className="btn white" disabled={busy} onClick={close}>
            Đóng
          </button>
          {mode === 'detail' &&
            row &&
            (row.status !== 'cancelled' ||
              (c?.open && students.some((u) => u.id === row.user.id))) && (
              <button
                className={
                  'btn ' + (row.status === 'cancelled' ? 'solid' : 'danger21')
                }
                onClick={() =>
                  open(row.status === 'cancelled' ? 'restore' : 'cancel', row)
                }
              >
                {row.status === 'cancelled' ? 'Ghi danh lại' : 'Hủy ghi danh'}
              </button>
            )}
          {(mode === 'add' || mode === 'cancel' || mode === 'restore') && (
            <button
              className={'btn ' + (mode === 'cancel' ? 'danger21' : 'solid')}
              disabled={busy || (mode === 'add' && !picked.length)}
              onClick={save}
            >
              {mode === 'add'
                ? 'Ghi danh'
                : mode === 'cancel'
                  ? 'Xác nhận hủy'
                  : 'Xác nhận ghi danh'}
            </button>
          )}
        </div>
      </dialog>
    </main>
  );
}
