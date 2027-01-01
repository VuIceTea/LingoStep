import { useState, useRef, useEffect, type CSSProperties } from 'react';
import {
  LuFileText,
  LuChartNoAxesCombined,
  LuHeadset,
  LuPlus,
  LuPencil,
  LuTrash2,
  LuDownload,
  LuChevronDown,
  LuX,
  LuCheck,
  LuClock,
  LuHistory,
  LuStar,
} from 'react-icons/lu';
import './tools.css';
export type Template = {
  id: number;
  title: string;
  topic: string;
  body: string;
  uses: number;
  revision: number;
};
type Metrics = {
  count: number;
  first: number | null;
  duration: number | null;
  score: number | null;
};
type Report = {
  total: Metrics;
  stars: number[];
  points: { label: string; count: number }[];
  team: (Metrics & { name: string })[];
};
const url = '/api/auth/admin-support',
  titles = ['Mẫu phản hồi nhanh', 'Hiệu quả hỗ trợ', 'Hộp thư hỗ trợ'],
  icons = [LuFileText, LuChartNoAxesCombined, LuHeadset],
  colors = ['#774bd7', '#266cce', '#cd6b0c', '#008468'];
const format = (n: number | null, s: string) =>
  n === null ? '—' : n.toLocaleString('vi-VN') + s;
export function Tools({
  tab,
  change,
  topics,
  templates,
  refresh,
  insert,
  query,
  pick,
}: {
  tab: number;
  change: (i: number) => void;
  topics: string[];
  templates: Template[];
  refresh: () => void;
  insert: (x: Template) => void;
  query: string;
  pick: (
    title: string,
    items: string[],
    selected: number,
    choose: (i: number) => void,
  ) => void;
}) {
  const [topic, filter] = useState(''),
    [days, period] = useState(7),
    [report, set] = useState<Report>(),
    [error, warn] = useState(''),
    [busy, lock] = useState(false),
    [item, edit] = useState<Partial<Template>>({}),
    [remove, deleting] = useState(false),
    [open, toggle] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    body = useRef<HTMLTextAreaElement>(null);
  const q = query.trim().toLowerCase(),
    list = templates.filter(
      (x) =>
        (!topic || x.topic === topic) &&
        (x.title + ' ' + x.body).toLowerCase().includes(q),
    );
  useEffect(() => {
    if (tab !== 1) return;
    let controller: AbortController | undefined;
    function load() {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      fetch(url + '?view=report/' + days + '/json', { signal })
        .then((res) => {
          if (!res.ok) throw Error();
          return res.json();
        })
        .then((x) => {
          if (!signal.aborted) {
            set(x);
            warn('');
          }
        })
        .catch(() => {
          if (!signal.aborted) warn('Không tải được thống kê.');
        });
    }
    load();
    window.addEventListener('support-changed', load);
    return () => {
      controller?.abort();
      window.removeEventListener('support-changed', load);
    };
  }, [days, tab]);
  function start(x: Partial<Template>, del = false) {
    edit(x);
    deleting(del);
    toggle(false);
    warn('');
    dialog.current?.showModal();
  }
  async function save() {
    const { id, revision, title, topic: category } = item;
    if (!remove && (!title?.trim() || !body.current?.value.trim()))
      return warn('Vui lòng nhập tên và nội dung mẫu.');
    lock(true);
    try {
      const res = await fetch(url + '?action=templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          remove
            ? { action: 'delete', id, revision }
            : {
                action: id ? 'edit' : 'create',
                id,
                revision,
                title,
                topic: category,
                body: body.current?.value,
              },
        ),
      });
      if (!res.ok) {
        if (res.status === 409) refresh();
        return warn(
          res.status === 409
            ? 'Mẫu đã thay đổi. Đóng cửa sổ và mở lại mẫu.'
            : 'Không lưu được mẫu. Vui lòng kiểm tra quyền chỉnh sửa.',
        );
      }
      dialog.current?.close();
      filter('');
      change(0);
      refresh();
    } catch {
      warn('Không kết nối được máy chủ.');
    } finally {
      lock(false);
    }
  }
  const team =
    report?.team.filter((x) => x.name.toLowerCase().includes(q)) ?? [];
  return (
    <>
      <div className="split40">
        <div>
          <h1>{titles[tab]}</h1>
          <p>
            {
              [
                'Quản lý câu trả lời theo chủ đề và chèn mẫu vào yêu cầu hỗ trợ.',
                'Theo dõi tốc độ xử lý và mức độ hài lòng của học viên.',
                'Tiếp nhận yêu cầu, phản hồi học viên và theo dõi tiến độ xử lý.',
              ][tab]
            }
          </p>
        </div>
        <div className="actions40">
          {tab === 0 ? (
            <button
              className="primary40"
              onClick={() => start({ topic: topic || topics[0] })}
            >
              <LuPlus /> Tạo mẫu
            </button>
          ) : tab === 1 ? (
            <>
              <button
                className="bt40"
                onClick={() =>
                  pick(
                    'Khoảng thời gian',
                    ['7 ngày qua', '30 ngày qua'],
                    days === 7 ? 0 : 1,
                    (i) => {
                      const next = i ? 30 : 7;
                      if (next !== days) {
                        set(undefined);
                        period(next);
                      }
                    },
                  )
                }
              >
                {days} ngày qua <LuChevronDown />
              </button>
              <a
                className="primary40 export45"
                href={url + '?view=report/' + days + '/xlsx'}
                download
                title="Xuất toàn bộ báo cáo trong kỳ"
              >
                <LuDownload /> Xuất Excel
              </a>
            </>
          ) : null}
        </div>
      </div>
      <div className="tabs45">
        {titles.map((label, i) => {
          const Icon = icons[i];
          return (
            <button
              key={label}
              aria-pressed={tab === i}
              className={tab === i ? 'primary40' : 'bt40'}
              onClick={() => {
                warn('');
                change(i);
              }}
            >
              <Icon />
              {label}
            </button>
          );
        })}
      </div>
      {tab === 0 && (
        <div className="grid45">
          <section className="box40">
            <h2>Chủ đề</h2>
            {['', ...topics].map((t) => (
              <button
                key={t}
                className={'group45 ' + (topic === t ? 'chosen45' : '')}
                onClick={() => filter(t)}
              >
                {t || 'Tất cả mẫu'}
                <span>
                  {templates.filter((x) => !t || t === x.topic).length}
                </span>
              </button>
            ))}
          </section>
          <section className="box40">
            <h2>Thư viện mẫu</h2>
            {!list.length && <p>Không tìm thấy mẫu phù hợp.</p>}
            {list.map((x) => {
              const color = colors[(topics.indexOf(x.topic) + 1) % 4];
              return (
                <article className="row45" key={x.id}>
                  <div>
                    <span
                      className="pill45"
                      style={{ color, background: color + '14' }}
                    >
                      {x.topic}
                    </span>{' '}
                    <small>{x.uses} lượt dùng</small>
                    <h3>{x.title}</h3>
                    <p>{x.body}</p>
                  </div>
                  <div className="actions40">
                    <button className="mint40" onClick={() => insert(x)}>
                      Dùng mẫu
                    </button>
                    <button
                      className="icon40"
                      title="Sửa mẫu"
                      onClick={() => start(x)}
                    >
                      <LuPencil />
                    </button>
                    <button
                      className="icon40"
                      title="Xóa mẫu"
                      style={{ color: '#c32846' }}
                      onClick={() => start(x, true)}
                    >
                      <LuTrash2 />
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        </div>
      )}
      <dialog
        ref={dialog}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <div className="split40">
          <h2>
            {remove
              ? 'Xóa mẫu phản hồi?'
              : item.id
                ? 'Chỉnh sửa mẫu'
                : 'Tạo mẫu phản hồi'}
          </h2>
          <button
            disabled={busy}
            className="icon40"
            aria-label="Đóng"
            onClick={() => dialog.current?.close()}
          >
            <LuX />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          inert={busy}
        >
          {remove ? (
            <p>{item.title}</p>
          ) : (
            <>
              <label>
                Tên mẫu
                <input
                  required
                  maxLength={90}
                  value={item.title ?? ''}
                  onChange={(e) => edit({ ...item, title: e.target.value })}
                />
              </label>
              <div className="select45">
                Chủ đề
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => toggle(!open)}
                >
                  {item.topic}
                  <LuChevronDown />
                </button>
                {open && (
                  <div>
                    {topics.map((t) => (
                      <button
                        type="button"
                        key={t}
                        onClick={() => {
                          edit({ ...item, topic: t });
                          toggle(false);
                        }}
                      >
                        {t}
                        {item.topic === t && <LuCheck />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <label>
                Nội dung
                <textarea
                  ref={body}
                  required
                  rows={5}
                  maxLength={4000}
                  value={item.body ?? ''}
                  onChange={(e) => edit({ ...item, body: e.target.value })}
                />
              </label>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="split40">
            {!remove && (
              <button
                type="button"
                className="mint40"
                onClick={() => {
                  const el = body.current!;
                  el.setRangeText(
                    '{tên}',
                    el.selectionStart,
                    el.selectionEnd,
                    'end',
                  );
                  edit({ ...item, body: el.value });
                  el.focus();
                }}
              >
                + Chèn tên học viên
              </button>
            )}
            <button
              className="primary40"
              style={remove ? { background: '#c32846' } : undefined}
            >
              {remove ? 'Xóa mẫu' : 'Lưu mẫu'}
            </button>
          </div>
        </form>
      </dialog>
      {tab === 1 &&
        (error ? (
          <p role="alert">{error}</p>
        ) : !report ? (
          <p>Đang tải thống kê…</p>
        ) : (
          <>
            <div className="stats42">
              {[
                'Đã giải quyết',
                'Phản hồi đầu tiên',
                'Xử lý trung bình',
                'Điểm hài lòng',
              ].map((t, i) => {
                const Icon = [LuCheck, LuClock, LuHistory, LuStar][i],
                  m = report.total;
                return (
                  <button
                    key={t}
                    style={{ '--c': colors[i] } as CSSProperties}
                    onClick={() =>
                      document
                        .getElementById('team45')
                        ?.scrollIntoView({ behavior: 'smooth' })
                    }
                  >
                    <span>
                      <i>
                        <Icon />
                      </i>
                      {t}
                    </span>
                    <b>
                      {
                        [
                          m.count,
                          format(m.first, ' phút'),
                          format(m.duration, ' phút'),
                          format(m.score, ' / 5'),
                        ][i]
                      }
                    </b>
                  </button>
                );
              })}
            </div>
            <div className="grid45 charts45">
              <section className="box40">
                <h2>Yêu cầu đã giải quyết</h2>
                <div className="bars45">
                  {report.points.map((p) => (
                    <div
                      key={p.label}
                      style={{
                        height:
                          (p.count * 75) /
                            Math.max(1, ...report.points.map((x) => x.count)) +
                          '%',
                      }}
                    >
                      <b>{p.count}</b>
                      <small>{p.label}</small>
                    </div>
                  ))}
                </div>
              </section>
              <section className="box40">
                <h2>Đánh giá của học viên</h2>
                {report.stars.map((n, i) => (
                  <div className="stars45" key={i}>
                    {5 - i} ★
                    <div>
                      <div
                        style={{
                          width:
                            (n * 100) /
                              Math.max(
                                1,
                                report.stars.reduce((a, b) => a + b, 0),
                              ) +
                            '%',
                        }}
                      />
                    </div>
                    {n}
                  </div>
                ))}
              </section>
            </div>
            <section className="box40" id="team45" style={{ overflow: 'auto' }}>
              <h2>Hiệu quả từng nhân viên</h2>
              <table>
                <thead>
                  <tr>
                    {[
                      'Nhân viên',
                      'Đã xử lý',
                      'Phản hồi đầu',
                      'Xử lý TB',
                      'Hài lòng',
                    ].map((t) => (
                      <th key={t}>{t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {team.map((x, i) => (
                    <tr key={i}>
                      <td>{x.name}</td>
                      <td>{x.count}</td>
                      <td>{format(x.first, ' phút')}</td>
                      <td>{format(x.duration, ' phút')}</td>
                      <td>{format(x.score, ' / 5')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!team.length && <p>Chưa có dữ liệu phù hợp.</p>}
              <p>
                Tính theo người đánh dấu đã giải quyết trong kỳ. Thời gian phản
                hồi đầu tiên chỉ tính trả lời công khai. Tệp Excel gồm tất cả
                nhân viên trong kỳ.
              </p>
            </section>
          </>
        ))}
    </>
  );
}
