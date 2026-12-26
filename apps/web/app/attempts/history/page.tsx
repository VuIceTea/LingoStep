'use client';
import { useEffect, useState, useRef } from 'react';
import { request } from '../../student/client';
import { icon } from '../../tests/icons';
import { Brand } from '../[id]/brand';
import { duration } from '../[id]/model';
import type { HistoryItem as Row } from './model';
import { Retry } from './retry';
import '../[id]/room.css';
import './history.css';

const date = (r: Row) =>
  new Date(r.submitted_at).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
const day = (r: Row) =>
  new Date(r.submitted_at).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
  });
const detail = (r: Row) => '/attempts/' + r.id + '/result';
const pct = (a: number, b: number) =>
  b ? Math.round((100 * a) / b) + '%' : '—';
const signed = (n: number) => (n > 0 ? '+' : '') + Number(n.toFixed(2));
const graded = (r: Row) => r.status === 'graded' && r.score !== null;
const group = (r: Row) => [r.version, ...r.sections].join('/');
const label = (r: Row) => r.title + ' · ' + r.part + ' · ' + date(r);
function Trend({ rows }: { rows: Row[] }) {
  const [hover, set] = useState<Row>();
  const [width, resize] = useState(650);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) =>
      resize(Math.max(230, e.contentRect.width)),
    );
    ro.observe(ref.current!);
    return () => ro.disconnect();
  }, []);
  const list = rows.slice(0, 30).reverse(),
    last = list.at(-1),
    first = list[0],
    focus = hover && list.includes(hover) ? hover : last;
  const scale = last?.maximum || 100,
    mixed = list.some((r) => group(r) !== group(first));
  const value = (r: Row) =>
    mixed ? (100 * (r.score ?? 0)) / (r.maximum || 1) : (r.score ?? 0);
  const unit = mixed ? 100 : scale;
  const h = width < 500 ? 164 : 183,
    x = (i: number) =>
      list.length === 1
        ? width / 2
        : 34 + ((width - 56) * i) / (list.length - 1),
    y = (n: number) => h + 12 - (h * n) / unit;
  let d = first ? 'M' + x(0) + ' ' + y(value(first)) : '';
  list.slice(1).forEach((r, i) => {
    const mid = (x(i) + x(i + 1)) / 2;
    d +=
      ' C' +
      mid +
      ' ' +
      y(value(list[i])) +
      ' ' +
      mid +
      ' ' +
      y(value(r)) +
      ' ' +
      x(i + 1) +
      ' ' +
      y(value(r));
  });
  const skip = Math.max(1, Math.ceil(list.length / Math.floor(width / 62)));
  return (
    <article ref={ref}>
      <div className="f13 charthead13">
        <h2>Điểm theo từng lần thi</h2>
        {last && list.length > 1 && (
          <span className="label13">
            {signed(value(last) - value(first))} {mixed ? 'điểm %' : 'điểm'} so
            với lần đầu biểu đồ
          </span>
        )}
      </div>
      {!last ? (
        <p>Chưa có bài đã chấm.</p>
      ) : (
        <>
          <svg className="plot13" viewBox={'0 0 ' + width + ' ' + (h + 46)}>
            <defs>
              <linearGradient id="grad13" x2="0" y2="1">
                <stop stopColor="#16c896" stopOpacity=".3" />
                <stop offset="1" stopColor="#16c896" stopOpacity=".01" />
              </linearGradient>
            </defs>
            {[0, 1, 2, 3, 4].map((i) => (
              <g key={i}>
                <text y={y((unit * i) / 4) + 4} x="0">
                  {Number(((unit * i) / 4).toFixed(2))}
                </text>
                <path
                  d={'M30 ' + y((unit * i) / 4) + 'H' + width}
                  stroke="#dcece6"
                  strokeDasharray="4 5"
                />
              </g>
            ))}
            <path d={d + 'V' + y(0) + 'H' + x(0) + 'Z'} fill="url(#grad13)" />
            <path d={d} stroke="#009675" strokeWidth="3.5" fill="none" />
            {list.map((r, i) => (
              <a
                key={r.id}
                href={detail(r)}
                className="hit13"
                onMouseEnter={() => set(r)}
                onFocus={() => set(r)}
                aria-label={label(r)}
              >
                <title>{label(r) + ' · ' + r.score + '/' + r.maximum}</title>
                <circle
                  cx={x(i)}
                  cy={y(value(r))}
                  r={list.length > 15 ? 3 : 6}
                  fill="white"
                  stroke="#009675"
                  strokeWidth="3"
                />
                {(i === list.length - 1 ||
                  (i % skip === 0 && i <= list.length - 1 - skip)) && (
                  <text x={x(i)} y={h + 34} textAnchor="middle">
                    {day(r)}
                  </text>
                )}
              </a>
            ))}
          </svg>
          <div className="f13">
            <small>
              {focus &&
                day(focus) +
                  ' · ' +
                  focus.score +
                  ' điểm · ' +
                  focus.correct +
                  '/' +
                  focus.total +
                  ' câu đúng'}
            </small>
            <small>{mixed ? '% điểm tối đa' : 'Thang điểm ' + scale}</small>
          </div>
          {rows.length > 30 && <small>30 lượt gần nhất</small>}
        </>
      )}
    </article>
  );
}
function Stats({ rows }: { rows: Row[] }) {
  const sum = (
    k: 'seconds' | 'total' | 'correct' | 'incorrect' | 'unanswered',
  ) => rows.reduce((s, r) => s + r[k], 0);
  const c = sum('correct'),
    w = sum('incorrect'),
    u = sum('unanswered'),
    n = sum('total'),
    other = n - c - w - u;
  const sec = sum('seconds'),
    mix = rows.some((r) => group(r) !== group(rows[0]));
  const points = rows.map((r) =>
    mix ? (100 * (r.score ?? 0)) / (r.maximum || 1) : (r.score ?? 0),
  );
  const fmt = (v: number) =>
    rows.length ? Number(v.toFixed(1)) + (mix ? '%' : '') : '—';
  const metrics = [
    ['read', 'Lượt đã chấm', rows.length, '#008366', '#fff'],
    [
      'target',
      'Điểm trung bình',
      fmt(points.reduce((s, p) => s + p, 0) / points.length),
      '#7052cf',
      '#efeaff',
    ],
    ['cup', 'Điểm cao nhất', fmt(Math.max(...points)), '#d77a00', '#fff2d9'],
    [
      'clock',
      'Thời gian làm bài',
      sec < 3600
        ? duration(sec)
        : Math.floor(sec / 3600) + 'h ' + (Math.floor(sec / 60) % 60) + 'p',
      '#3182d0',
      '#e6f3ff',
    ],
  ] as const;
  return (
    <>
      <div className="metrics13">
        {metrics.map(([k, t, v, color, background]) => (
          <section key={k}>
            <i className="ball13" style={{ color, background }}>
              {icon(k)}
            </i>
            <div>
              <small>{t}</small>
              <b>{v}</b>
            </div>
          </section>
        ))}
      </div>
      <div className="plots13">
        <Trend rows={rows} />
        <article>
          <h2>Thống kê câu trả lời</h2>
          <div
            id="ring13"
            style={{
              background: n
                ? `conic-gradient(#009776 ${(100 * c) / n}%,#ff8274 0 ${(100 * (c + w)) / n}%,#dce6e4 0 ${(100 * (c + w + u)) / n}%,#af9aff 0)`
                : '#e8efec',
            }}
          >
            <div>
              <strong>{pct(c, n)}</strong>
              <small>Tỷ lệ đúng</small>
            </div>
          </div>
          <div className="legend13">
            {['Đúng', 'Sai', 'Bỏ trống', 'Chấm riêng'].map((t, i) =>
              i === 3 && !other ? null : (
                <span key={t} className="key13">
                  <i
                    style={{
                      background: ['#009776', '#ff8274', '#cddbd7', '#af9aff'][
                        i
                      ],
                    }}
                  />
                  {t}
                  <b>{[c, w, u, other][i]}</b>
                </span>
              ),
            )}
          </div>
        </article>
      </div>
    </>
  );
}
function Compare({ rows }: { rows: Row[] }) {
  const [a, first] = useState(rows.at(-1)!),
    [b, last] = useState(rows[0]);
  function select(r: Row, left: boolean) {
    const list = left
      ? rows
      : rows.filter((x) => group(x) === group(a) && x.id !== a.id);
    return (
      <select
        aria-label={left ? 'Lần thứ nhất' : 'Lần thứ hai'}
        value={r.id}
        onChange={(e) => {
          const row = list[e.target.selectedIndex];
          if (left) {
            first(row);
            if (row.id === b.id || group(row) !== group(b))
              last(
                rows.find((x) => group(row) === group(x) && row.id !== x.id)!,
              );
          } else last(row);
        }}
      >
        {list.map((x) => (
          <option key={x.id} value={x.id}>
            {date(x)} · {x.score} điểm · {x.title} · {x.part}
          </option>
        ))}
      </select>
    );
  }
  return (
    <>
      <p>
        {a.title} · {a.part}
      </p>
      <div className="line13">
        Ngày thi{select(a, true)}
        {select(b, false)}
      </div>
      {(
        ['score', 'correct', 'incorrect', 'unanswered', 'seconds'] as const
      ).map((k, i) => (
        <div className="line13" key={k}>
          {['Điểm số', 'Câu đúng', 'Câu sai', 'Bỏ trống', 'Thời gian'][i]}
          <b>{k === 'seconds' ? duration(a.seconds) : a[k]}</b>
          <b>{k === 'seconds' ? duration(b.seconds) : b[k]}</b>
        </div>
      ))}
      <div className="msg13">
        Lần thứ hai so với lần thứ nhất · {signed(b.score! - a.score!)} điểm ·{' '}
        {signed(b.seconds - a.seconds)} giây
      </div>
      <a className="go13" href={detail(b)}>
        Xem bài thứ hai →
      </a>
    </>
  );
}
export default function History() {
  const [all, load] = useState<Row[]>(),
    [error, fail] = useState(''),
    [range, period] = useState(30),
    [mode, filter] = useState(''),
    [limit, more] = useState(10),
    [popup, show] = useState<'compare' | 'retry'>();
  const dialog = useRef<HTMLDialogElement>(null),
    menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    let live = true;
    request<Row[]>('test-attempts/history')
      .then((r) => {
        if (live) load(r);
      })
      .catch((e) => {
        if (live) fail(e.message);
      });
    function close(e: Event) {
      if (menu.current && !menu.current.contains(e.target as Node))
        menu.current.open = false;
    }
    document.addEventListener('click', close);
    return () => {
      live = false;
      document.removeEventListener('click', close);
    };
  }, []);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - range + 1);
  const rows = (all ?? []).filter(
    (r) =>
      (!range || new Date(r.submitted_at) >= start) &&
      (!mode || r.mode === mode),
  );
  const done = rows.filter(graded),
    groups = new Map<string, number>();
  for (const r of done) groups.set(group(r), (groups.get(group(r)) ?? 0) + 1);
  const pairs = done.filter((r) => groups.get(group(r))! > 1),
    retry = done.filter((r) => r.incorrect + r.unanswered > 0);
  function open(p: 'compare' | 'retry') {
    show(p);
    dialog.current?.showModal();
  }
  return (
    <div className="examPage">
      <header className="examHeader">
        <div className="wrap">
          <Brand />
          <div className="center11">Góc học tập</div>
          <div className="right11">
            <button onClick={() => location.assign('/tests')}>
              Thư viện đề thi {icon('arrow')}
            </button>
          </div>
        </div>
      </header>
      <main id="h13">
        <div className="f13 title13">
          <div className="p13">
            <i className="ball13 hero13">
              <svg
                width="27"
                height="27"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
              >
                <path d="M3 4v16h18M6 14l5-5 4 4 6-8m-5 0h5v5" />
              </svg>
            </i>
            <div>
              <h1>Tiến bộ của bạn</h1>
              <small>
                {done.length && done.every((r) => group(r) === group(done[0]))
                  ? done[0].exam + ' · ' + done[0].part
                  : 'Lịch sử và kết quả luyện thi'}
              </small>
            </div>
          </div>
          <div className="p13">
            <details id="dates13" ref={menu}>
              <summary>
                {icon('clock')}
                {range ? range + ' ngày qua' : 'Mọi thời điểm'}
                {icon('down')}
              </summary>
              <div className="menu13">
                {[7, 14, 30, 0].map((d) => (
                  <button
                    key={d}
                    className={range === d ? 'active13' : ''}
                    onClick={() => {
                      period(d);
                      more(10);
                      menu.current!.open = false;
                    }}
                  >
                    {d ? d + ' ngày qua' : 'Mọi thời điểm'}
                  </button>
                ))}
              </div>
            </details>
            <button
              className="go13"
              id="cmp13"
              disabled={!pairs.length}
              onClick={() => open('compare')}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                stroke="currentColor"
                fill="none"
                strokeWidth="2"
              >
                <path d="M3 7h17l-4-4M21 17H4l4 4" />
              </svg>
              So sánh hai lần thi
            </button>
          </div>
        </div>
        {error ? (
          <article role="alert">
            {error} <button onClick={() => location.reload()}>Thử lại</button>
          </article>
        ) : !all ? (
          <article>Đang tải lịch sử…</article>
        ) : (
          <>
            <Stats rows={done} />
            <article id="logs13">
              <div className="f13 logshead13">
                <h2>
                  Lịch sử làm bài <small>({rows.length})</small>
                </h2>
                <div className="tools13">
                  {['', 'practice', 'full'].map((m, i) => (
                    <button
                      key={m}
                      className={mode === m ? 'sel13' : ''}
                      onClick={() => {
                        filter(m);
                        more(10);
                      }}
                    >
                      {['Tất cả', 'Luyện tập', 'Thi thử'][i]}
                    </button>
                  ))}
                </div>
                <button
                  id="retry13"
                  disabled={!retry.length}
                  onClick={() => open('retry')}
                >
                  {icon('history')}Luyện lại câu sai
                </button>
              </div>
              <div id="items13">
                {!rows.length && (
                  <p>
                    Chưa có lượt thi trong bộ lọc này.{' '}
                    <a href="/tests">Chọn đề thi →</a>
                  </p>
                )}
                {rows.slice(0, limit).map((r) => (
                  <div key={r.id} className="entry13">
                    <div>
                      <b>{r.title}</b>
                      <small>
                        {date(r)} · {r.part} · {duration(r.seconds)}
                      </small>
                    </div>
                    <div>
                      <span className="pill13">
                        {r.mode === 'full' ? 'Thi thử' : 'Luyện tập'}
                      </span>
                    </div>
                    <div>
                      <b>
                        {graded(r) ? r.score + '/' + r.maximum : 'Đang chấm'}
                      </b>
                      <small>Điểm</small>
                    </div>
                    <div>
                      {graded(r) && (
                        <>
                          <b className="pct13">{pct(r.correct, r.total)}</b>
                          <small>
                            {r.correct}/{r.total} câu đúng
                          </small>
                        </>
                      )}
                    </div>
                    <button onClick={() => location.assign(detail(r))}>
                      Chi tiết {icon('arrow')}
                    </button>
                  </div>
                ))}
              </div>
              {limit < rows.length && (
                <button onClick={() => more(limit + 10)}>Xem thêm</button>
              )}
            </article>
            <small className="note13">
              Thống kê chỉ tính bài đã chấm. Chỉ so sánh hai lượt cùng phiên bản
              đề và phần thi.
            </small>
          </>
        )}
      </main>
      <dialog
        id="pop13"
        aria-labelledby="popup-title13"
        ref={dialog}
        onClose={() => show(undefined)}
      >
        <div className="f13">
          <h2 id="popup-title13">
            {popup === 'compare' ? 'So sánh hai lần thi' : 'Luyện lại câu sai'}
          </h2>
          <button
            className="close13"
            aria-label="Đóng"
            onClick={() => dialog.current?.close()}
          >
            {icon('close')}
          </button>
        </div>
        {popup === 'compare' && <Compare rows={pairs} />}{' '}
        {popup === 'retry' && <Retry rows={retry} />}
      </dialog>
    </div>
  );
}
