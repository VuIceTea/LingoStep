'use client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Icon } from '../icons';
import { Dropdown } from '../question-bank/dropdown';
import '../question-bank/bank.css';
import '../permissions/permissions.css';
import './assignments.css';
const path = '/api/auth/admin-assignments';
const duties: Record<string, string> = {
  lead: 'Phụ trách chính',
  co: 'Đồng giảng dạy',
  assistant: 'Trợ giảng',
};
const labels: Record<string, string> = {
  'course.read': 'Xem nội dung',
  'course.edit': 'Sửa bài học',
  'media.upload': 'Quản lý học liệu',
  grade: 'Chấm bài',
  'course.progress': 'Xem tiến độ',
  'course.publish': 'Xuất bản',
};
const desc = [
  'Mở nội dung khóa học.',
  'Thêm và cập nhật bài học.',
  'Tải video và tài liệu trong bài học. Cần quyền sửa bài học.',
  'Chấm bài thi thuộc lượt ghi danh.',
  'Xem tiến độ học viên của khóa.',
  'Chuyển khóa học sang trạng thái xuất bản.',
];
type Row = {
  course_id: string;
  teacher_id: string;
  duty: string;
  rights: string[];
  revision?: string;
};
type Data = {
  courses: {
    id: string;
    title: string;
    _count: { lessions: number; enrollments: number };
  }[];
  teachers: { id: string; display_name: string; status: string }[];
  rows: Row[];
  allowed: string[];
  history: {
    id: number;
    actor: string;
    teacher: string;
    course: string;
    created_at: string;
    action: string;
    detail: { before: Row | null; after: Row | null };
  }[];
};
type Mode = 'edit' | 'scope' | 'remove' | 'history';
const empty: Row = { course_id: '', teacher_id: '', duty: 'co', rights: [] };
export default function Assignments() {
  const [data, set] = useState<Data>(),
    [id, select] = useState(''),
    [q, search] = useState(''),
    [draft, edit] = useState(empty),
    [mode, show] = useState<Mode>(),
    [error, fail] = useState(''),
    [msg, tell] = useState(''),
    [busy, wait] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const ac = new AbortController();
    fetch(path, { signal: ac.signal, cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const d = await r.json();
        if (!ac.signal.aborted) {
          set(d);
          select(d.courses[0]?.id || '');
        }
      })
      .catch(() => {
        if (!ac.signal.aborted)
          fail('Không tải được phân công. Kiểm tra quyền Admin và kết nối.');
      });
    return () => ac.abort();
  }, []);
  useEffect(() => {
    if (mode) dialog.current?.showModal();
    else dialog.current?.close();
  }, [mode]);
  if (!data)
    return (
      <main>
        <p>{error || 'Đang tải phân công…'}</p>
      </main>
    );
  const { courses, teachers, rows, history, allowed } = data;
  const titles = Object.fromEntries(courses.map((c) => [c.id, c.title])),
    names = Object.fromEntries(teachers.map((t) => [t.id, t.display_name]));
  const course = courses.find((c) => c.id === id),
    list = (c: string) => rows.filter((x) => x.course_id === c),
    used = new Set(rows.map((x) => x.course_id)).size;
  const available = (c: string) =>
    teachers.filter(
      (t) =>
        t.status === 'active' && !list(c).some((x) => x.teacher_id === t.id),
    );
  const visible = courses.filter((c) =>
    c.title.toLowerCase().includes(q.trim().toLowerCase()),
  );
  const effective = (x: Row) =>
    teachers.find((t) => t.id === x.teacher_id)?.status === 'active' &&
    allowed.includes('course.read')
      ? x.rights.filter(
          (k) =>
            allowed.includes(k) &&
            (k !== 'media.upload' || allowed.includes('course.edit')),
        )
      : [];
  const pills = (a: string[]) => (
    <div className="pills21">
      {a.map((k) => (
        <span key={k}>{labels[k]}</span>
      ))}
    </div>
  );
  function reset(c: string, duty = 'co') {
    const choices =
      duty === 'lead'
        ? Object.keys(labels).slice(0, 5)
        : duty === 'co'
          ? Object.keys(labels).slice(0, 4)
          : ['course.read', 'course.progress'];
    return choices.filter(
      (k) =>
        allowed.includes(k) &&
        (k !== 'media.upload' || allowed.includes('course.edit')),
    );
  }
  function start(c: string) {
    edit({
      ...empty,
      course_id: c,
      teacher_id: available(c)[0]?.id || '',
      rights: reset(c),
    });
    fail('');
    show('edit');
  }
  function open(m: Mode, x: Row = empty) {
    edit({ ...x, rights: effective(x) });
    fail('');
    show(m);
  }
  async function save() {
    if (busy) return;
    wait(true);
    fail('');
    try {
      const {
        course_id: course,
        teacher_id: teacher,
        revision,
        duty,
        rights,
      } = draft;
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          course,
          teacher,
          revision,
          ...(mode === 'remove'
            ? { action: 'remove' }
            : { action: 'save', duty, rights }),
        }),
      });
      if (!res.ok) {
        fail(
          res.status === 409
            ? 'Khóa học đã có giáo viên phụ trách chính hoặc phân công đã thay đổi. Kiểm tra và tải lại trang.'
            : 'Không thể lưu. Kiểm tra quyền và trạng thái giáo viên.',
        );
        return;
      }
      set(await res.json());
      select(course);
      search('');
      tell(
        (mode === 'remove' ? 'Đã gỡ phân công' : 'Đã lưu phân công') +
          ' · ' +
          names[teacher],
      );
      show(undefined);
    } catch {
      fail('Lỗi kết nối. Tải lại để kiểm tra kết quả.');
    } finally {
      wait(false);
    }
  }
  const lead = list(draft.course_id).some(
    (x) => x.duty === 'lead' && x.teacher_id !== draft.teacher_id,
  );
  const blocked =
    !draft.teacher_id ||
    !draft.rights.includes('course.read') ||
    (draft.duty === 'lead' && lead);
  const scope = (t: string) => open('scope', { ...empty, teacher_id: t });
  return (
    <main id="roles20" className="assign21">
      <div className="title">
        <div>
          <h1>Phân công giáo viên</h1>
          <p>Quản lý đội ngũ giảng dạy và quyền truy cập theo từng khóa học.</p>
        </div>
        <div className="flex20">
          <button className="btn white" onClick={() => open('history')}>
            <Icon n="test" />
            Nhật ký
          </button>
          <button
            disabled={!course}
            className="btn solid"
            onClick={() => start(id)}
          >
            <Icon n="users" />
            Phân công giáo viên
          </button>
        </div>
      </div>
      <div className="rolegrid">
        {[
          'Khóa học đã phân công',
          'Giáo viên tham gia',
          'Khóa chưa phân công',
        ].map((n, i) => (
          <div
            key={n}
            className="box rolecard"
            style={
              {
                '--bg': ['#dcf8ef', '#eee9ff', '#fff1dc'][i],
                '--ink': ['#008269', '#7145c8', '#ad5a00'][i],
              } as CSSProperties
            }
          >
            <span className="symbol20">
              <Icon n={(['book', 'users', 'cal'] as const)[i]} />
            </span>
            <div>
              <small>{n}</small>
              <b>
                {
                  [
                    used + ' / ' + courses.length,
                    new Set(rows.map((x) => x.teacher_id)).size,
                    courses.length - used,
                  ][i]
                }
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
              value={q}
              type="search"
              placeholder="Tìm khóa học…"
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div id="categories20">
            {visible.map((c) => (
              <button
                key={c.id}
                className={'cat20 ' + (id === c.id ? 'active' : '')}
                aria-pressed={id === c.id}
                onClick={() => {
                  select(c.id);
                  tell('');
                }}
              >
                <span className="book21">
                  <Icon n="book" />
                </span>
                <div>
                  <b>{c.title}</b>
                  <small>
                    {list(c.id).length
                      ? list(c.id).length + ' giáo viên'
                      : 'Chưa phân công'}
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
          {course ? (
            <>
              <div className="flex20 between20">
                <div>
                  <h2>{course.title}</h2>
                  <small>
                    {course._count.enrollments} học viên ·{' '}
                    {course._count.lessions} bài học
                  </small>
                </div>
                <button
                  className="link"
                  disabled={!teachers.length}
                  onClick={() =>
                    scope(list(id)[0]?.teacher_id || teachers[0]?.id)
                  }
                >
                  <Icon n="eye" />
                  Kiểm tra quyền
                </button>
              </div>
              <div className="group20">
                <span>Giáo viên được phân công ({list(id).length})</span>
                <button className="link" onClick={() => start(id)}>
                  + Thêm giáo viên
                </button>
              </div>
              {list(id).map((x) => (
                <div className="row21" key={x.teacher_id}>
                  <span
                    className="avatar21"
                    style={
                      x.duty === 'lead'
                        ? {}
                        : x.duty === 'co'
                          ? { background: '#e2f2ff', color: '#2168ad' }
                          : { background: '#ffedda', color: '#aa5500' }
                    }
                  >
                    {names[x.teacher_id]
                      ?.split(' ')
                      .slice(-2)
                      .map((s: string) => s[0])
                      .join('')}
                  </span>
                  <div className="name21">
                    <button onClick={() => scope(x.teacher_id)}>
                      {names[x.teacher_id]}
                    </button>
                    <small>{duties[x.duty]}</small>
                    {effective(x).length ? (
                      pills(effective(x))
                    ) : (
                      <small>Không có quyền hiện hành</small>
                    )}
                  </div>
                  <div className="actions21 flex20">
                    <button
                      className="round quiet"
                      title="Chỉnh sửa"
                      onClick={() => open('edit', x)}
                    >
                      <Icon n="edit" />
                    </button>
                    <button
                      className="round quiet"
                      title="Gỡ phân công"
                      onClick={() => open('remove', x)}
                    >
                      <Icon n="close" />
                    </button>
                  </div>
                </div>
              ))}
              {!list(id).length && (
                <p style={{ padding: '24px 0' }}>
                  Chưa có giáo viên được phân công.
                </p>
              )}
              <div className="note21">
                <b>Phạm vi truy cập</b>
                <br />
                Giáo viên chỉ được thao tác trong khóa học đã phân công. Quyền
                thực tế phụ thuộc vào{' '}
                <a href="/admin/permissions">quyền của vai trò Giáo viên</a>.
              </div>
              <p id="msg21" role="status">
                {msg}
              </p>
            </>
          ) : (
            <a href="/admin/courses">Tạo khóa học trước khi phân công →</a>
          )}
        </section>
      </div>
      <dialog
        id="review21"
        ref={dialog}
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) show(undefined);
        }}
      >
        <div className="flex20 between20">
          <h2>
            {mode === 'edit'
              ? draft.revision
                ? 'Chỉnh sửa phân công'
                : 'Phân công giáo viên'
              : mode === 'scope'
                ? 'Kiểm tra quyền truy cập'
                : mode === 'history'
                  ? 'Nhật ký phân công'
                  : 'Gỡ phân công?'}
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
        {mode === 'edit' && (
          <>
            {draft.revision ? (
              <div className="change21">
                {titles[draft.course_id]}
                <br />
                <b>{names[draft.teacher_id]}</b>
              </div>
            ) : (
              <>
                <label>Khóa học</label>
                <Dropdown
                  label="Khóa học"
                  icon="book"
                  value={draft.course_id}
                  options={titles}
                  change={start}
                />
                <label>Giáo viên</label>
                {draft.teacher_id ? (
                  <Dropdown
                    label="Giáo viên"
                    icon="cap"
                    value={draft.teacher_id}
                    change={(teacher_id) => edit({ ...draft, teacher_id })}
                    options={Object.fromEntries(
                      available(draft.course_id).map((t) => [
                        t.id,
                        t.display_name,
                      ]),
                    )}
                  />
                ) : (
                  <p>
                    Không còn giáo viên khả dụng.{' '}
                    <a href="/admin/users">Quản lý tài khoản</a>
                  </p>
                )}
              </>
            )}
            {draft.teacher_id && (
              <>
                <label>Trách nhiệm</label>
                <Dropdown
                  label="Trách nhiệm"
                  icon="cap"
                  options={duties}
                  value={draft.duty}
                  change={(duty) =>
                    edit({
                      ...draft,
                      duty,
                      rights: reset(draft.course_id, duty),
                    })
                  }
                />
                {lead && draft.duty === 'lead' && (
                  <p role="alert">Khóa học đã có giáo viên phụ trách chính.</p>
                )}
                <label>Quyền trong khóa học</label>
                {Object.entries(labels).map(([k, n], i) => (
                  <label className="opt21" key={k}>
                    <input
                      type="checkbox"
                      checked={draft.rights.includes(k)}
                      disabled={
                        !i ||
                        !allowed.includes(k) ||
                        (k === 'media.upload' &&
                          !draft.rights.includes('course.edit'))
                      }
                      onChange={(e) =>
                        edit({
                          ...draft,
                          rights: e.target.checked
                            ? [...draft.rights, k]
                            : draft.rights.filter(
                                (v) =>
                                  v !== k &&
                                  !(
                                    k === 'course.edit' && v === 'media.upload'
                                  ),
                              ),
                        })
                      }
                    />
                    <span>
                      {n}
                      <small>
                        {allowed.includes(k)
                          ? desc[i]
                          : 'Chưa được cấp ở vai trò Giáo viên.'}
                      </small>
                    </span>
                  </label>
                ))}
                {!allowed.includes('course.read') && (
                  <a href="/admin/permissions">
                    Cấp quyền xem khóa học cho Giáo viên trước →
                  </a>
                )}
              </>
            )}
          </>
        )}
        {mode === 'scope' && (
          <>
            <Dropdown
              label="Giáo viên"
              icon="cap"
              options={names}
              value={draft.teacher_id}
              change={scope}
            />
            {courses.map((c) => {
              const x = list(c.id).find(
                  (t) => t.teacher_id === draft.teacher_id,
                ),
                rights = x ? effective(x) : [];
              return (
                <div key={c.id} className="change21">
                  <div className="flex20 between20">
                    <b>{c.title}</b>
                    {x && rights.length ? (
                      <span className="good20">{duties[x.duty]}</span>
                    ) : (
                      <span className="red20">Không có quyền</span>
                    )}
                  </div>
                  {pills(rights)}
                </div>
              );
            })}
          </>
        )}
        {mode === 'remove' && (
          <p>
            Gỡ {names[draft.teacher_id]} khỏi khóa {titles[draft.course_id]}?
            Các khóa khác và dữ liệu đã tạo được giữ nguyên.
          </p>
        )}
        {mode === 'history' &&
          (history.length ? (
            history.map((h) => (
              <div key={h.id} className="change21">
                <small>
                  {h.actor} · {new Date(h.created_at).toLocaleString('vi-VN')}
                </small>
                <b>
                  {h.action === 'create'
                    ? 'Phân công'
                    : h.action === 'edit'
                      ? 'Chỉnh sửa'
                      : 'Gỡ phân công'}{' '}
                  · {h.teacher}
                </b>
                <br />
                {h.course}
                {[h.detail.before, h.detail.after].map(
                  (v, j) =>
                    v && (
                      <small key={j}>
                        {j ? 'Sau' : 'Trước'} · {duties[v.duty]} ·{' '}
                        {v.rights.map((k) => labels[k]).join(', ')}
                      </small>
                    ),
                )}
              </div>
            ))
          ) : (
            <p>Chưa có thay đổi.</p>
          ))}
        {error && <p role="alert">{error}</p>}
        <div className="foot16">
          <button
            className="btn white"
            disabled={busy}
            onClick={() => show(undefined)}
          >
            {mode === 'edit' || mode === 'remove' ? 'Hủy' : 'Đóng'}
          </button>
          {(mode === 'remove' || mode === 'edit') && (
            <button
              className={'btn ' + (mode === 'edit' ? 'solid' : 'danger21')}
              disabled={busy || (mode === 'edit' && blocked)}
              onClick={save}
            >
              {mode === 'edit' ? 'Lưu phân công' : 'Gỡ phân công'}
            </button>
          )}
        </div>
      </dialog>
    </main>
  );
}
