'use client';
import { useEffect, useState, useRef, type CSSProperties } from 'react';
import {
  LuBookOpen,
  LuStar,
  LuClock,
  LuMail,
  LuReply,
  LuCheck,
  LuTrash2,
  LuRotateCcw,
  LuChevronDown,
  LuSend,
  LuX,
  LuFileText,
} from 'react-icons/lu';
import '../../support/support.css';
import './reviews.css';

type Stats = {
  total: number;
  average: number | null;
  count: number;
  stars: number[];
  pending: number;
  unanswered: number;
};
type Row = {
  id: number;
  courseId: string;
  name: string;
  stars: number;
  created: string;
  status: 'pending' | 'visible' | 'hidden';
  body: string;
  reply: string | null;
  revision: number;
};
type Data = {
  rows: Row[];
  stats: Stats;
  courses: { id: string; title: string; stats: Stats }[];
};
const api = '/api/auth/reviews',
  filters = ['Tất cả', 'Chờ duyệt', 'Đã hiển thị', 'Đã ẩn', 'Chưa phản hồi'],
  status = ['', 'pending', 'visible', 'hidden'],
  colors = ['#774bd7', '#266cce', '#cd6b0c', '#008468'];
const mean = (s: Stats) => s.average?.toLocaleString('vi-VN') ?? '—';
function Stars({ n }: { n: number }) {
  return (
    <span className="gold" aria-label={n + ' sao'}>
      {'★'.repeat(n)}
      <span style={{ color: '#dae4e1' }}>{'★'.repeat(5 - n)}</span>
    </span>
  );
}
function Pick({
  items,
  value,
  choose,
  course = false,
}: {
  items: string[];
  value: number;
  choose: (i: number) => void;
  course?: boolean;
}) {
  const [open, toggle] = useState(false),
    root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(e: Event) {
      if (!root.current?.contains(e.target as Node)) toggle(false);
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [open]);
  return (
    <div
      className={'pick46 ' + (course ? 'courses46' : '')}
      ref={root}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          toggle(false);
          root.current?.querySelector('button')?.focus();
        }
      }}
    >
      <button
        className={course ? 'bt40' : 'mint40'}
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        {course && <LuBookOpen />}
        {!value && !course ? 'Số sao' : items[value]}
        <LuChevronDown />
      </button>
      {open && (
        <div>
          {items.map((v, i) => (
            <button
              key={i}
              className={i === value ? 'selected' : ''}
              onClick={() => {
                choose(i);
                toggle(false);
                root.current?.querySelector('button')?.focus();
              }}
            >
              {v}
              {i === value && <LuCheck />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export default function Reviews() {
  const [data, set] = useState<Data>(),
    [course, select] = useState(''),
    [state, filter] = useState(0),
    [star, rate] = useState(0),
    [q, search] = useState(''),
    [busy, lock] = useState(false),
    [error, warn] = useState(''),
    [drafts, write] = useState<Record<number, string>>({}),
    [editing, edit] = useState<Row>(),
    [target, ask] = useState<{ row: Row; remove: boolean }>();
  const dialog = useRef<HTMLDialogElement>(null),
    text = useRef<HTMLTextAreaElement>(null);
  async function load() {
    try {
      const res = await fetch(api);
      if (!res.ok) throw Error();
      set(await res.json());
    } catch {
      warn('Không tải được danh sách. Kiểm tra kết nối và quyền truy cập.');
    }
  }
  useEffect(() => {
    void load();
    const find = (e: Event) => search((e as CustomEvent<string>).detail);
    window.addEventListener('admin-search', find);
    return () => window.removeEventListener('admin-search', find);
  }, []);
  useEffect(() => {
    if (target) dialog.current?.showModal();
  }, [target]);
  useEffect(() => {
    if (editing) {
      text.current?.focus({ preventScroll: true });
      text.current?.closest('article')?.scrollIntoView({ block: 'nearest' });
    }
  }, [editing]);
  function reset(i = 0, id = '') {
    select(id);
    filter(i);
    rate(0);
    search('');
    const input = document.querySelector<HTMLInputElement>(
      '#admin14 .head14 input',
    );
    if (input) input.value = '';
  }
  function cancel(id: number) {
    edit(undefined);
    write((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }
  async function save(
    r: Row,
    action: string,
    extra: Record<string, string> = {},
  ) {
    lock(true);
    warn('');
    try {
      const res = await fetch(api, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: r.id,
          revision: r.revision,
          action,
          ...extra,
        }),
      });
      if (res.status === 409) {
        warn('Nhận xét đã thay đổi. Vui lòng kiểm tra lại trước khi lưu.');
        edit(undefined);
      } else if (!res.ok) throw Error();
      else if (action !== 'status') cancel(r.id);
      else if (editing?.id === r.id) edit(undefined);
      await load();
    } catch {
      warn('Không thể lưu thay đổi. Kiểm tra quyền kiểm duyệt và thử lại.');
    } finally {
      lock(false);
    }
  }
  if (!data) return <main>{error || 'Đang tải đánh giá…'}</main>;
  const { courses, rows } = data,
    index = courses.findIndex((c) => c.id === course),
    s = courses[index]?.stats ?? data.stats;
  const titles = new Map(courses.map((c) => [c.id, c.title]));
  const list = rows.filter(
    (x) =>
      (!course || x.courseId === course) &&
      (!state ||
        (state === 4
          ? !x.reply && x.status !== 'hidden'
          : x.status === status[state])) &&
      (!star || x.stars === star) &&
      [x.name, x.body, x.reply, titles.get(x.courseId)]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  return (
    <main id="reviews46">
      <div inert={busy}>
        <div className="split40">
          <div>
            <h1>Đánh giá khóa học</h1>
            <p>
              Kiểm duyệt nhận xét, phản hồi học viên và theo dõi chất lượng khóa
              học.
            </p>
          </div>
          <Pick
            course
            items={['Tất cả khóa học', ...courses.map((c) => c.title)]}
            value={index + 1}
            choose={(i) => select(courses[i - 1]?.id ?? '')}
          />
        </div>
        <div className="stats42">
          {[
            'Tổng đánh giá',
            'Điểm trung bình',
            'Chờ duyệt',
            'Chưa phản hồi',
          ].map((t, i) => {
            const Icon = [LuFileText, LuStar, LuClock, LuMail][i],
              k = [0, 2, 1, 4][i];
            return (
              <button
                key={t}
                className={state === k ? 'active' : ''}
                style={{ '--c': colors[[0, 2, 3, 1][i]] } as CSSProperties}
                onClick={() => reset(k, course)}
              >
                <span>
                  <i>
                    <Icon />
                  </i>
                  {t}
                </span>
                <b>{[s.total, mean(s) + ' / 5', s.pending, s.unanswered][i]}</b>
                <small>
                  {
                    [
                      'Tất cả trạng thái',
                      'Chỉ tính đánh giá hiển thị',
                      'Cần kiểm duyệt',
                      'Không tính nhận xét ẩn',
                    ][i]
                  }
                </small>
              </button>
            );
          })}
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="layout46">
          <section className="box40">
            <div className="actions40" id="controls">
              {filters.slice(0, 4).map((t, i) => (
                <button
                  key={t}
                  className={state === i ? 'primary40' : 'mint40'}
                  onClick={() => filter(i)}
                >
                  {t}
                </button>
              ))}
              <Pick
                items={[
                  'Tất cả số sao',
                  '5 sao',
                  '4 sao',
                  '3 sao',
                  '2 sao',
                  '1 sao',
                ]}
                value={star ? 6 - star : 0}
                choose={(i) => rate(i ? 6 - i : 0)}
              />
              <button
                title="Đặt lại bộ lọc"
                className="icon40"
                onClick={() => reset()}
              >
                <LuRotateCcw />
              </button>
            </div>
            <div className="split40">
              <h2>
                {state === 4 ? filters[4] : 'Nhận xét học viên'}{' '}
                <span className="count40">{list.length}</span>
              </h2>
              <small>Mới nhất trước</small>
            </div>
            {!list.length && <p>Không có nhận xét phù hợp.</p>}
            {list.map((x) => {
              const color = colors[x.id % 4],
                k = status.indexOf(x.status),
                draft = drafts[x.id] ?? x.reply ?? '';
              return (
                <article key={x.id}>
                  <div className="split40">
                    <div className="who">
                      <span
                        className="face43"
                        style={{ background: color + '18', color }}
                      >
                        {x.name
                          .trim()
                          .split(/\s+/)
                          .slice(-2)
                          .map((v) => v[0])
                          .join('')}
                      </span>
                      <div>
                        <b>{x.name}</b>
                        <br />
                        <Stars n={x.stars} />{' '}
                        <small>
                          {' '}
                          · {new Date(x.created).toLocaleDateString('vi-VN')}
                        </small>
                      </div>
                    </div>
                    <span className={'status s' + k}>{filters[k]}</span>
                  </div>
                  <div className="course">
                    <LuBookOpen />
                    {titles.get(x.courseId)}
                  </div>
                  <p>{x.body}</p>
                  {x.reply && (
                    <blockquote>
                      <b>LingoStep</b>
                      <br />
                      {x.reply}
                    </blockquote>
                  )}
                  {editing?.id === x.id ? (
                    <form
                      className="editor46"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (draft.trim())
                          void save(editing, 'reply', { reply: draft });
                      }}
                    >
                      <label htmlFor="reply46">
                        <LuReply />
                        Trả lời {x.name}
                      </label>
                      <textarea
                        ref={text}
                        id="reply46"
                        maxLength={1500}
                        rows={3}
                        placeholder="Nhập phản hồi của LingoStep…"
                        value={draft}
                        onChange={(e) =>
                          write({ ...drafts, [x.id]: e.target.value })
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') cancel(x.id);
                          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey))
                            e.currentTarget.form?.requestSubmit();
                        }}
                      />
                      <div className="foot46">
                        <output>{draft.length} / 1500</output>
                        <button
                          type="button"
                          className="mint40"
                          onClick={() => cancel(x.id)}
                        >
                          Hủy
                        </button>
                        <button disabled={!draft.trim()} className="primary40">
                          <LuSend />
                          {x.reply ? 'Lưu thay đổi' : 'Gửi phản hồi'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="actions40">
                      <button className="mint40" onClick={() => edit(x)}>
                        <LuReply />
                        {x.reply ? 'Sửa phản hồi' : 'Phản hồi'}
                      </button>
                      {k !== 2 && (
                        <button
                          className="primary40"
                          onClick={() =>
                            save(x, 'status', { status: 'visible' })
                          }
                        >
                          <LuCheck />
                          {k === 1 ? 'Duyệt' : 'Hiển thị lại'}
                        </button>
                      )}
                      {k !== 3 && (
                        <button
                          className="plain40"
                          onClick={() => ask({ row: x, remove: false })}
                        >
                          Ẩn
                        </button>
                      )}
                      <button
                        className="icon40"
                        title="Xóa nhận xét"
                        style={{ color: '#b63546', marginLeft: 'auto' }}
                        onClick={() => ask({ row: x, remove: true })}
                      >
                        <LuTrash2 />
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </section>
          <div>
            <section className="box40" id="chart46">
              <h2>Phân bố số sao</h2>
              <div className="score">
                <strong>{mean(s)}</strong>
                <div>
                  <Stars n={Math.round(s.average ?? 0)} />
                  <br />
                  <small>{s.count} đánh giá đang hiển thị</small>
                </div>
              </div>
              {s.stars.map((count, i) => (
                <button
                  className="line46"
                  key={i}
                  onClick={() => {
                    reset(2, course);
                    rate(5 - i);
                  }}
                >
                  <span>{5 - i} ★</span>
                  <i>
                    <em
                      style={{ width: (count * 100) / (s.count || 1) + '%' }}
                    />
                  </i>
                  {count}
                </button>
              ))}
            </section>
            <section className="box40" id="ranks">
              <h2>Điểm theo khóa học</h2>
              {courses.map((c) => (
                <button
                  className="rank"
                  key={c.id}
                  onClick={() => reset(2, c.id)}
                >
                  <div>
                    {c.title}
                    <br />
                    <small>{c.stats.count} đánh giá hiển thị</small>
                  </div>
                  <b>{mean(c.stats)} ★</b>
                </button>
              ))}
            </section>
          </div>
        </div>
      </div>
      <dialog
        ref={dialog}
        aria-labelledby="title46"
        onClose={() => ask(undefined)}
      >
        {target && (
          <>
            <div className="split40">
              <h2 id="title46">{target.remove ? 'Xóa' : 'Ẩn'} nhận xét?</h2>
              <button
                className="icon40"
                aria-label="Đóng"
                onClick={() => dialog.current?.close()}
              >
                <LuX />
              </button>
            </div>
            <div className="confirm46">
              <p>
                {target.remove
                  ? 'Nhận xét và phản hồi đi kèm sẽ bị xóa. Bạn không thể hoàn tác thao tác này.'
                  : 'Nhận xét sẽ không xuất hiện trên trang khóa học. Bạn có thể hiển thị lại sau.'}
              </p>
              <blockquote>
                <b>{target.row.name}</b>
                <br />
                {target.row.body}
              </blockquote>
              <div className="pair">
                <button onClick={() => dialog.current?.close()}>Hủy</button>
                <button
                  className={target.remove ? 'danger' : 'hide46'}
                  onClick={() => {
                    dialog.current?.close();
                    void (target.remove
                      ? save(target.row, 'delete')
                      : save(target.row, 'status', { status: 'hidden' }));
                  }}
                >
                  {target.remove ? 'Xóa' : 'Ẩn'} nhận xét
                </button>
              </div>
            </div>
          </>
        )}
      </dialog>
    </main>
  );
}
