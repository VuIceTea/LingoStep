'use client';
import Storage from '../settings/storage';
import {
  useEffect,
  useState,
  useRef,
  useCallback,
  type CSSProperties,
} from 'react';
import { Icon } from '../icons';
import '../analytics/analytics.css';
import '../orders/orders.css';
import './monitor.css';
const endpoint = '/api/auth/admin-monitor';
const keys = ['api', 'db', 'media', 'disk'] as const;
type Metric = (typeof keys)[number];
const names = {
    api: 'API',
    db: 'PostgreSQL',
    media: 'Kho media',
    disk: 'Ổ lưu trữ',
  },
  titles = {
    api: 'Độ trễ API',
    db: 'Độ trễ PostgreSQL',
    media: 'Độ trễ kho media',
    disk: 'Mức sử dụng ổ đĩa',
  },
  colors = { api: '#008568', db: '#3077dd', media: '#009378', disk: '#8760de' },
  icons = {
    api: 'trend23',
    db: 'layers',
    media: 'media',
    disk: 'disk',
  } as const;
type Point = { at: number } & Record<Metric, number | null>;
type EventRow = {
  id: number;
  metric: Metric;
  started: number;
  ended: number | null;
  reason: string;
  seen: number | null;
};
type Data = {
  latest:
    | null
    | (Point & {
        connections: number;
        limit: number;
        free: number;
        total: number;
        dbSize: number;
      });
  points: Point[];
  events: EventRow[];
};
const gb = (v: number) =>
  (v / 1073741824).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) +
  ' GB';
const time = (t: number) =>
  new Date(t).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const value = (n: number | null, key: Metric) =>
  n === null ? 'Gián đoạn' : n + (key === 'disk' ? '%' : ' ms');
function Tabs({
  items,
  index,
  pick,
}: {
  items: string[];
  index: number;
  pick: (n: number) => void;
}) {
  return (
    <div className="tabs24">
      {items.map((x, i) => (
        <button
          key={x}
          className={i === index ? 'sel24' : ''}
          aria-pressed={i === index}
          onClick={() => pick(i)}
        >
          {x}
        </button>
      ))}
    </div>
  );
}
function Chart({ points, k }: { points: Point[]; k: Metric }) {
  const [hover, set] = useState<number>();
  const max =
    k === 'disk'
      ? 100
      : Math.ceil(Math.max(4, ...points.map((p) => p[k] ?? 0)) / 4) * 4;
  const x = (i: number) => 48 + (i * 520) / Math.max(points.length - 1, 1),
    y = (v: number) => 175 - (150 * v) / max;
  const selected = hover === undefined ? null : points[hover];
  if (!points.length) return <p className="hint">Đang chờ lần đo đầu tiên…</p>;
  const path = points
    .map((p, i) =>
      p[k] === null
        ? ''
        : (i && points[i - 1][k] !== null ? 'L' : 'M') + x(i) + ',' + y(p[k]),
    )
    .join(' ');
  return (
    <div id="chart">
      <svg viewBox="0 0 610 214" aria-label={titles[k]}>
        <defs>
          <linearGradient id="fill32" x2="0" y2="1">
            <stop stopColor={colors[k]} stopOpacity=".22" />
            <stop offset="1" stopColor={colors[k]} stopOpacity=".01" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <path
              stroke="#dae8e4"
              strokeDasharray="4 4"
              d={'M42 ' + y((max * i) / 4) + 'H574'}
            />
            <text x="35" textAnchor="end" y={y((max * i) / 4) + 4}>
              {(max * i) / 4}
            </text>
          </g>
        ))}
        {points.every((p) => p[k] !== null) && (
          <path
            d={path + ' L' + x(points.length - 1) + ',175 L48,175 Z'}
            fill="url(#fill32)"
          />
        )}
        <path d={path} stroke={colors[k]} strokeWidth="3" fill="none" />
        {points.map((p, i) => (
          <g key={p.at}>
            {p[k] !== null ? (
              <circle
                cx={x(i)}
                cy={y(p[k])}
                r={hover === i ? 5 : 3}
                fill="white"
                stroke={colors[k]}
                strokeWidth="2"
              />
            ) : (
              <path
                d={'M' + x(i) + ' 169v6'}
                stroke="#d33850"
                strokeWidth="4"
              />
            )}
            {i % Math.max(1, Math.ceil(points.length / 6)) === 0 && (
              <text x={x(i)} y={202} textAnchor="middle">
                {new Date(p.at).toLocaleString('vi-VN', {
                  timeZone: 'Asia/Ho_Chi_Minh',
                  ...(points.at(-1)!.at - points[0].at > 86400000
                    ? { day: 'numeric', month: 'numeric' }
                    : { hour: '2-digit', minute: '2-digit' }),
                })}
              </text>
            )}
          </g>
        ))}
      </svg>
      {points.map((p, i) => (
        <button
          key={p.at}
          aria-label={time(p.at) + ' ' + value(p[k], k)}
          style={{
            left: (x(i) / 610) * 100 + '%',
            transform: 'translateX(-50%)',
            width: Math.min(12, 85 / Math.max(1, points.length - 1)) + '%',
            padding: 0,
          }}
          onMouseEnter={() => set(i)}
          onClick={() => set(i)}
          onFocus={() => set(i)}
        />
      ))}
      {selected && (
        <output style={{ left: '50%' }}>
          {time(selected.at)} · {value(selected[k], k)}
        </output>
      )}
    </div>
  );
}
export default function Monitor() {
  const [data, set] = useState<Data>(),
    [metric, pick] = useState<Metric>('api'),
    [range, period] = useState(1),
    [filter, choose] = useState(0),
    [query, search] = useState(''),
    [modal, show] = useState<number>(),
    [offline, lost] = useState(false),
    [busy, wait] = useState(false),
    [err, error] = useState(''),
    dialog = useRef<HTMLDialogElement>(null),
    seq = useRef(0);
  const load = useCallback(async () => {
    const id = ++seq.current;
    try {
      const res = await fetch(endpoint + '?range=' + [1, 24, 168][range], {
        cache: 'no-store',
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) throw Error();
      const d: Data = await res.json();
      if (id === seq.current) {
        set(d);
        lost(!!d.latest && Date.now() - d.latest.at > 60000);
      }
    } catch {
      if (id === seq.current) lost(true);
    }
  }, [range]);
  useEffect(() => {
    void load();
    let last = Date.now();
    const stream = new EventSource(endpoint + '?events=1');
    stream.onmessage = () => {
      last = Date.now();
      void load();
    };
    const timer = setInterval(() => {
      if (Date.now() - last > 21000) void load();
    }, 10000);
    const find = (e: Event) =>
      search((e as CustomEvent<string>).detail.toLowerCase().trim());
    window.addEventListener('admin-search', find);
    return () => {
      seq.current++;
      stream.close();
      clearInterval(timer);
      window.removeEventListener('admin-search', find);
    };
  }, [load]);
  async function act(id?: number) {
    wait(true);
    error('');
    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(id ? { id } : {}),
      });
      if (!r.ok) throw Error();
      await load();
    } catch {
      error('Không thực hiện được yêu cầu. Vui lòng thử lại.');
    } finally {
      wait(false);
    }
  }
  const s = data?.latest,
    events = data?.events ?? [],
    active = events.filter((e) => !e.ended),
    first = active.find((e) => !e.seen) ?? active[0],
    detail = events.find((e) => e.id === modal);
  function open(id: number) {
    show(id);
    dialog.current?.showModal();
  }
  const list = events.filter(
    (e) =>
      (!filter || (filter === 1 ? !e.ended : !!e.ended)) &&
      (names[e.metric] + ' ' + e.reason).toLowerCase().includes(query),
  );
  const vals =
    data?.points.flatMap((p) => (p[metric] === null ? [] : [p[metric]])) ?? [];
  return (
    <main id="reports" className="orders24 monitor32">
      <div className="title">
        <div>
          <h1>Sức khỏe hệ thống</h1>
          <p>
            {s ? 'Kiểm tra lúc ' + time(s.at) : 'Đang kết nối…'} · Cập nhật mỗi
            15 giây
          </p>
        </div>
        <div className="r23">
          <button className="btn" onClick={() => open(-1)}>
            <Icon n="settings" />
            Ngưỡng cảnh báo
          </button>
          <button className="btn solid" disabled={busy} onClick={() => act()}>
            <Icon n="reset" />
            {busy ? 'Đang kiểm tra…' : 'Kiểm tra ngay'}
          </button>
        </div>
      </div>
      {err && <p role="alert">{err}</p>}
      <div role="status" className={'note ' + (!offline && !first ? 'ok' : '')}>
        <Icon n={offline || first ? 'flag' : 'shield'} />
        <div>
          <b>
            {offline
              ? 'Mất kết nối giám sát'
              : first
                ? names[first.metric] + ' · ' + first.reason
                : s
                  ? 'Tất cả dịch vụ hoạt động bình thường'
                  : 'Đang thu thập dữ liệu'}
          </b>
          <p>
            {offline
              ? 'Dữ liệu bên dưới là lần đo gần nhất. Đang thử kết nối lại.'
              : first
                ? active.length +
                  ' sự cố đang xảy ra · Từ ' +
                  time(first.started)
                : 'Hệ thống đang tự động theo dõi các dịch vụ.'}
          </p>
        </div>
        {first && (
          <button onClick={() => open(first.id)}>Chi tiết sự cố →</button>
        )}
      </div>
      <div className="rack">
        {keys.map((k) => {
          const alert = active.some((e) => e.metric === k);
          return (
            <button
              key={k}
              aria-pressed={metric === k}
              className={metric === k ? 'chosen' : ''}
              style={{ '--t': alert ? '#c73248' : colors[k] } as CSSProperties}
              onClick={() => pick(k)}
            >
              <span className="k">
                <i>
                  <Icon n={icons[k]} />
                </i>
                {names[k]}
              </span>
              <strong className={alert ? 'bad' : ''}>
                {s ? value(s[k], k) : '—'}
              </strong>
              <small>
                {!s
                  ? 'Chờ đo'
                  : s[k] === null
                    ? 'Không có phản hồi'
                    : k === 'api'
                      ? 'HTTP 200 · Kiểm tra nội bộ'
                      : k === 'db'
                        ? s.connections + '/' + s.limit + ' kết nối'
                        : k === 'media'
                          ? 'Đã kết nối kho media'
                          : 'Còn trống ' + gb(s.free)}
              </small>
            </button>
          );
        })}
      </div>
      <div className="pair">
        <section>
          <div className="r23">
            <h2>{titles[metric]}</h2>
            <Tabs
              items={['1 giờ', '24 giờ', '7 ngày']}
              index={range}
              pick={period}
            />
          </div>
          <div className="hint">
            Hiện tại <b>{s ? value(s[metric], metric) : '—'}</b> · Trung bình
            cao nhất{' '}
            <b>{vals.length ? value(Math.max(...vals), metric) : '—'}</b>
          </div>
          <Chart key={metric + range} points={data?.points ?? []} k={metric} />
        </section>
        <section>
          <div className="r23">
            <h2>Dung lượng lưu trữ</h2>
            <button
              className="eye24"
              aria-label="Chi tiết ổ đĩa"
              onClick={() => open(-2)}
            >
              <Icon n="eye" />
            </button>
          </div>
          <div
            className="ring"
            style={{
              background:
                'conic-gradient(#009b79 ' + (s?.disk ?? 0) + '%,#eff4f3 0)',
            }}
          >
            <div>
              {s?.disk != null ? s.disk + '%' : '—'}
              <small>Ổ lưu bản sao</small>
            </div>
          </div>
          {['Đã dùng', 'Còn trống', 'Tổng dung lượng'].map((v, i) => (
            <div className="line" key={v}>
              <i style={{ background: ['#009b79', '#abcfc4', '#8760de'][i] }} />
              {v}
              <b>
                {s?.total ? gb([s.total - s.free, s.free, s.total][i]) : '—'}
              </b>
            </div>
          ))}
        </section>
      </div>
      <Storage />
      <section>
        <div className="r23">
          <h2>Cảnh báo sự cố</h2>
          <Tabs
            items={['Tất cả', 'Đang xảy ra', 'Đã xử lý']}
            index={filter}
            pick={choose}
          />
        </div>
        {list.map((e) => (
          <div className="event" key={e.id}>
            <Icon n={icons[e.metric]} />
            <div>
              <b>
                {names[e.metric]} · {e.reason}
              </b>
              <small>
                {time(e.started)}
                {e.ended ? ' → ' + time(e.ended) : ''}
              </small>
            </div>
            <span className={'chip ' + (e.ended ? '' : 'red')}>
              {e.ended
                ? 'Đã xử lý'
                : e.seen
                  ? 'Đã xem · Đang xảy ra'
                  : 'Đang xảy ra'}
            </span>
            <button className="soft" onClick={() => open(e.id)}>
              Chi tiết →
            </button>
          </div>
        ))}
        {!list.length && <p className="hint">Không có cảnh báo phù hợp.</p>}
      </section>
      <dialog id="review32" ref={dialog}>
        <div className="r23">
          <h2>
            {detail
              ? names[detail.metric]
              : modal === -1
                ? 'Ngưỡng cảnh báo'
                : 'Ổ lưu trữ'}
          </h2>
          <button
            className="round"
            aria-label="Đóng"
            onClick={() => dialog.current?.close()}
          >
            <Icon n="close" />
          </button>
        </div>
        {detail ? (
          <>
            <p>
              {detail.reason} · Từ {time(detail.started)}
            </p>
            <p>
              {detail.ended
                ? 'Phục hồi lúc ' + time(detail.ended)
                : {
                    api: 'Kiểm tra tải và thời gian phản hồi của API.',
                    db: 'Kiểm tra kết nối và tải PostgreSQL.',
                    disk: 'Kiểm tra các bản sao cũ và dung lượng trống.',
                    media:
                      'Kiểm tra dịch vụ lưu trữ, cấu hình bucket và quyền truy cập.',
                  }[detail.metric]}
            </p>
            {detail.seen ? (
              <p>Đã xem lúc {time(detail.seen)}</p>
            ) : (
              !detail.ended && (
                <button
                  className="btn solid"
                  disabled={busy}
                  onClick={() => act(detail.id)}
                >
                  Xác nhận đã xem
                </button>
              )
            )}
          </>
        ) : modal === -1 ? (
          <p>
            API từ 500 ms · PostgreSQL từ 300 ms · Kho media từ 1.500 ms · Ổ đĩa
            từ 85%. Mất phản hồi cũng tạo cảnh báo. Khi chỉ số trở lại bình
            thường, sự cố tự chuyển sang đã xử lý.
          </p>
        ) : (
          <p>
            Ổ chứa bản sao lưu còn {s?.total ? gb(s.free) : '—'}. Dung lượng cơ
            sở dữ liệu PostgreSQL là {s?.db != null ? gb(s.dbSize) : '—'}. Kho
            media và cơ sở dữ liệu có thể dùng ổ đĩa riêng.
          </p>
        )}
        {err && <p role="alert">{err}</p>}
      </dialog>
    </main>
  );
}
