'use client';
import { Ring } from './charts';
import {
  useRef,
  useEffect,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import {
  PiReceiptLight,
  PiUsersLight,
  PiBookOpenLight,
  PiFileTextLight,
  PiDownloadSimpleLight,
  PiHeadsetLight,
  PiStarLight,
  PiFlagLight,
  PiEnvelopeSimpleLight,
  PiArrowUUpLeftLight,
  PiCaretRightLight,
  PiPulseLight,
  PiHardDriveLight,
  PiShieldLight,
  PiClockCounterClockwiseLight,
  PiTicketLight,
  PiLightningLight,
  PiCertificateLight,
  PiArrowsClockwiseLight,
} from 'react-icons/pi';
import '../support/support.css';
import './operations.css';
const keys = [
  'revenue',
  'students',
  'enrolled',
  'tests',
  'orders',
  'voucher',
  'flash',
  'certificates',
] as const;
type Key = (typeof keys)[number];
type Day = { date: string } & Record<Key, number>;
type Data = {
  daily: Day[];
  distribution: { name: string; count: number }[];
  ranking: { title: string; revenue: number; enrolled: number }[];
  tasks: number[];
  recent: { kind: number; title: string; at: string }[];
  sample: {
    at: number;
    disk: number | null;
    free: number;
    api: number | null;
    media: number | null;
    db: number | null;
  } | null;
  security: number;
  alerts: number;
  backup: { state: string; at: number } | null;
  at: number;
};
const colors = ['#008469', '#7752df', '#2776dc', '#d97712', '#db405d'],
  names = [
    'Doanh thu',
    'Học viên mới',
    'Lượt ghi danh',
    'Lượt làm bài thi',
    'Đơn thành công',
    'Voucher đã dùng',
    'Flash Sale',
    'Chứng chỉ đã cấp',
  ];
const fmt = (v: number) => v.toLocaleString('vi-VN'),
  money = (v: number) => fmt(v) + ' ₫',
  date = (d: string) => d.slice(5).split('-').reverse().join('/'),
  stamp = (d: string | number) =>
    new Date(d).toLocaleString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });
const sum = (a: Day[], k: Key) => a.reduce((n, d) => n + d[k], 0);
function growth(v: number, b: number) {
  if (v === b) return '0%';
  if (!b) return v > 0 ? 'Mới' : 'Giảm';
  return (
    (v > b ? '↗ +' : '↘ ') +
    fmt(Math.round(((v - b) * 1000) / Math.abs(b)) / 10) +
    '%'
  );
}
function csv(rows: Day[], source: string) {
  const lines = [
    ['Ngày', 'Nguồn doanh thu', ...names],
    ...rows.map((d) => [d.date, source, ...keys.map((k) => d[k])]),
  ];
  const a = document.createElement('a');
  a.download = 'LingoStep-' + source + '-' + rows.length + 'd.csv';
  a.href = URL.createObjectURL(
    new Blob(['\ufeff' + lines.map((l) => l.join(',')).join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function row(
  Icon: typeof PiUsersLight,
  title: string,
  sub: string,
  num: ReactNode,
  c: number,
  page: string,
) {
  return (
    <a
      className="row50"
      key={page + title}
      href={'/admin/' + page}
      style={{ '--ink': colors[c] } as CSSProperties}
    >
      <i>
        <Icon />
      </i>
      <div>
        {title}
        {sub && <small>{sub}</small>}
      </div>
      <b>{num}</b>
      <PiCaretRightLight />
    </a>
  );
}
function segment(
  options: string[],
  active: number,
  change: (v: number) => void,
) {
  return (
    <div className="seg">
      {options.map((o, i) => (
        <button
          key={o}
          aria-pressed={active === i}
          className={active !== i ? '' : o === 'Sandbox' ? 'sandbox' : 'on'}
          onClick={() => change(i)}
        >
          {o}
        </button>
      ))}
    </div>
  );
}
function graph(a: number[]) {
  const min = Math.min(0, ...a),
    max = Math.max(0, ...a),
    step = Math.max(1, Math.ceil((max - min) / 4)),
    lo = Math.floor(min / step) * step,
    hi = Math.max(lo + step * 4, Math.ceil(max / step) * step);
  const y = a.map((v) => (100 * (hi - v)) / (hi - lo));
  return {
    y,
    lo,
    hi,
    points: y.map((v, i) => ((i + 0.5) * 100) / a.length + ',' + v).join(' '),
  };
}
export default function Operations() {
  const [days, period] = useState(30),
    [mode, source] = useState(0),
    [metric, select] = useState(0),
    [pos, point] = useState(99),
    [packet, set] = useState<{ key: string; d: Data }>(),
    [message, status] = useState(''),
    [version, reload] = useState(0);
  const key = 'days=' + days + '&source=' + (mode ? 'sandbox' : 'real');
  useEffect(() => {
    let disposed = false,
      stream: EventSource | undefined,
      timer: ReturnType<typeof setTimeout>;
    const path = '/api/auth/operations?' + key;
    async function fallback() {
      try {
        const r = await fetch(path, { cache: 'no-store' });
        if (!r.ok) throw Error();
        const d = await r.json();
        if (!disposed) {
          set({ key, d });
          status('Đang kết nối lại');
        }
      } catch {
        if (!disposed) status('Mất kết nối · Đang thử lại');
      }
      if (!disposed) timer = setTimeout(connect, 5000);
    }
    function connect() {
      stream = new EventSource(path + '&live=1');
      stream.onmessage = (e) => {
        if (!disposed) {
          set({ key, d: JSON.parse(e.data) });
          status('');
        }
      };
      stream.onerror = () => {
        stream?.close();
        if (!disposed) void fallback();
      };
    }
    connect();
    return () => {
      disposed = true;
      stream?.close();
      clearTimeout(timer);
    };
  }, [key, version]);
  const d = packet?.key === key ? packet.d : null;
  const current = d?.daily.slice(days) || [],
    prev = d?.daily.slice(0, days) || [],
    step = days === 7 ? 1 : days / 10;
  const buckets = current
    .filter((_, i) => i % step === 0)
    .map((_, i) => current.slice(i * step, (i + 1) * step));
  const values = (i: number) => buckets.map((a) => sum(a, keys[i])),
    a = values(metric),
    g = graph(a),
    scale = Math.max(Math.abs(g.lo), Math.abs(g.hi)),
    divisor = metric ? 1 : scale >= 1000000 ? 1e6 : scale >= 1000 ? 1000 : 1,
    selected = Math.min(pos, a.length - 1),
    ink = colors[metric],
    s = d?.sample;
  const label = (i: number) =>
    date(buckets[i][0].date) +
    (step > 1 ? ' – ' + date(buckets[i][step - 1].date) : '') +
    ' · ' +
    (metric ? fmt(a[i]) : money(a[i]));
  const moneySource = mode ? 'Sandbox' : 'Thực thu';
  return (
    <main id="operations50">
      <div className="split40">
        <div>
          <div className="line">
            <h1>Tổng quan vận hành</h1>
            <span className={message ? 'muted' : 'live'}>
              {message ||
                (d
                  ? 'Cập nhật ' + new Date(d.at).toLocaleTimeString('vi-VN')
                  : 'Đang tải…')}
            </span>
          </div>
          {d && (
            <p>
              {date(current[0].date)} – {date(current.at(-1)!.date)} · So sánh
              với {days} ngày trước
            </p>
          )}
        </div>
        <div className="actions40">
          {segment(['Thực thu', 'Sandbox'], mode, source)}
          <select
            aria-label="Khoảng thời gian"
            value={days}
            onChange={(e) => {
              period(+e.target.value);
              point(99);
            }}
          >
            {[7, 30, 90].map((n) => (
              <option key={n} value={n}>
                {n} ngày qua
              </option>
            ))}
          </select>
          <button
            className="primary40"
            disabled={!d}
            onClick={() => csv(current, moneySource)}
          >
            <PiDownloadSimpleLight />
            Xuất CSV
          </button>
        </div>
      </div>
      {d && (
        <>
          <div className="stats42">
            {[PiReceiptLight, PiUsersLight, PiBookOpenLight, PiFileTextLight].map((Icon, i) => {
              const v = sum(current, keys[i]),
                b = sum(prev, keys[i]);
              return (
                <button
                  key={i}
                  className={metric === i ? 'active' : ''}
                  style={{ '--c': colors[i] } as CSSProperties}
                  onClick={() => select(i)}
                >
                  <span>
                    <i>
                      <Icon />
                    </i>
                    {names[i]}
                    <svg
                      className="spark50"
                      viewBox="0 -5 100 110"
                      preserveAspectRatio="none"
                      aria-hidden
                    >
                      <polyline
                        stroke={colors[i]}
                        vectorEffect="non-scaling-stroke"
                        strokeWidth="2"
                        fill="none"
                        points={graph(values(i)).points}
                      />
                    </svg>
                  </span>
                  <b className={i ? '' : 'cash'}>{i ? fmt(v) : money(v)}</b>
                  <small>
                    <strong
                      style={{
                        color: v === b ? 'inherit' : colors[v > b ? 0 : 4],
                      }}
                    >
                      {growth(v, b)}
                    </strong>{' '}
                    so với kỳ trước
                  </small>
                </button>
              );
            })}
          </div>
          <div className="ops">
            <section>
              <div className="line">
                <h2>
                  {
                    [
                      'Biểu đồ doanh thu',
                      'Tăng trưởng học viên',
                      'Ghi danh khóa học',
                      'Hoạt động luyện thi',
                    ][metric]
                  }
                </h2>
                {segment(
                  ['Doanh thu', 'Học viên', 'Ghi danh', 'Lượt thi'],
                  metric,
                  select,
                )}
              </div>
              <p>
                {metric
                  ? names[metric]
                  : moneySource +
                    ' · ' +
                    (divisor === 1e6
                      ? 'Triệu đồng'
                      : divisor === 1000
                        ? 'Nghìn đồng'
                        : 'Đồng')}{' '}
                · {step} ngày / điểm
              </p>
              <div className="plot" style={{ '--ink': ink } as CSSProperties}>
                {[0, 1, 2, 3, 4].map((j) => (
                  <div key={j} className="axis" style={{ top: j * 25 + '%' }}>
                    <span>
                      {fmt((g.hi - (j * (g.hi - g.lo)) / 4) / divisor)}
                    </span>
                  </div>
                ))}
                <svg viewBox="0 0 100 100" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="fade50" x2="0" y2="1">
                      <stop stopColor={ink} stopOpacity=".25" />
                      <stop offset="1" stopColor={ink} stopOpacity=".01" />
                    </linearGradient>
                  </defs>
                  <polygon
                    points={
                      50 / a.length +
                      ',100 ' +
                      g.points +
                      ' ' +
                      (100 - 50 / a.length) +
                      ',100'
                    }
                    fill="url(#fade50)"
                  />
                  <polyline
                    points={g.points}
                    vectorEffect="non-scaling-stroke"
                    stroke={ink}
                    strokeWidth="3"
                    fill="none"
                  />
                </svg>
                {a.map((v, i) => (
                  <button
                    key={i}
                    aria-label={label(i)}
                    onFocus={() => point(i)}
                    onMouseEnter={() => point(i)}
                    onClick={() => point(i)}
                    style={{
                      left: (i * 100) / a.length + '%',
                      width: 100 / a.length + '%',
                    }}
                  >
                    <em
                      style={{
                        top: g.y[i] + '%',
                        background: i === selected ? ink : 'white',
                      }}
                    />
                    <span>{date(buckets[i][0].date)}</span>
                  </button>
                ))}
                <strong
                  style={{
                    bottom: 106 - g.y[selected] + '%',
                    left:
                      'clamp(min(50%,100px),' +
                      ((selected + 0.5) * 100) / a.length +
                      '%,max(50%,100% - 100px))',
                  }}
                >
                  {label(selected)}
                </strong>
              </div>
            </section>
            <Distribution items={d.distribution} />
            <section>
              <div className="line">
                <h2>Khóa học nổi bật</h2>
                <small className="muted">Theo doanh thu</small>
              </div>
              {d.ranking.length ? (
                d.ranking.map((x, i) => (
                  <div key={i}>
                    {row(
                      PiBookOpenLight,
                      x.title,
                      fmt(x.enrolled) + ' lượt ghi danh',
                      <span className="cash">{money(x.revenue)}</span>,
                      i,
                      'analytics',
                    )}
                  </div>
                ))
              ) : (
                <p>Chưa có ghi danh hoặc giao dịch trong kỳ.</p>
              )}
            </section>
            <section>
              <div className="line">
                <h2>Cần xử lý</h2>
                <span className="count40">
                  {d.tasks.reduce((x, y) => x + y)} mục
                </span>
              </div>
              {[PiHeadsetLight, PiStarLight, PiFlagLight, PiEnvelopeSimpleLight, PiArrowUUpLeftLight].map((Icon, i) =>
                row(
                  Icon,
                  [
                    'Hỗ trợ chưa phản hồi',
                    'Đánh giá chờ duyệt',
                    'Báo cáo vi phạm',
                    'Liên hệ mới',
                    'Email gửi lỗi',
                  ][i],
                  '',
                  d.tasks[i],
                  [1, 3, 4, 2, 4][i],
                  ['support', 'reviews', 'reports', 'contacts', 'emails'][i],
                ),
              )}
            </section>

            <section>
              <div className="line">
                <h2>Hoạt động gần đây</h2>
                <button className="mint40" onClick={() => reload(version + 1)}>
                  <PiArrowsClockwiseLight />
                  Làm mới
                </button>
              </div>
              {d.recent.length ? (
                d.recent.map((x, i) => (
                  <div key={i}>
                    {row(
                      [PiUsersLight, PiReceiptLight, PiBookOpenLight, PiClockCounterClockwiseLight][x.kind],
                      x.title,
                      [
                        'Đăng ký học viên',
                        'Thanh toán · ' + moneySource,
                        'Khóa học đã xuất bản',
                        'Thao tác quản trị',
                      ][x.kind],
                      stamp(x.at),
                      x.kind,
                      ['users', 'orders', 'courses', 'audit'][x.kind],
                    )}
                  </div>
                ))
              ) : (
                <p>Chưa có hoạt động trong kỳ.</p>
              )}
            </section>
            <section>
              <div className="line">
                <h2>Sức khỏe hệ thống</h2>
                <a className="mint40" href="/admin/monitor">
                  Chi tiết →
                </a>
              </div>
              {row(
                PiPulseLight,
                'API · PostgreSQL · Media',
                s ? 'Lần đo ' + stamp(s.at) : 'Chưa có dữ liệu',
                !s || d.at - s.at > 120000
                  ? 'Chờ đo'
                  : d.alerts
                    ? d.alerts + ' sự cố'
                    : [s.api, s.db, s.media].includes(null)
                      ? 'Kiểm tra'
                      : 'Ổn định',
                d.alerts ? 4 : 0,
                'monitor',
              )}
              {row(
                PiHardDriveLight,
                'Dung lượng lưu trữ',
                s?.disk != null
                  ? 'Còn trống ' + fmt(Math.round(s.free / 1073741824)) + ' GB'
                  : '',
                s?.disk != null ? fmt(s.disk) + '%' : '—',
                2,
                'settings',
              )}
              {s?.disk != null && (
                <div className="track">
                  <div style={{ width: s.disk + '%', background: colors[2] }} />
                </div>
              )}
              {row(
                PiShieldLight,
                'Bảo mật',
                'Trong 24 giờ qua',
                d.security + ' cảnh báo',
                3,
                'security',
              )}
              {row(
                PiClockCounterClockwiseLight,
                'Sao lưu',
                d.backup ? stamp(d.backup.at) : '',
                !d.backup
                  ? 'Chưa có'
                  : d.backup.state === 'done'
                    ? 'Thành công'
                    : d.backup.state === 'running'
                      ? 'Đang chạy'
                      : 'Thất bại',
                1,
                'backups',
              )}
            </section>
            <div className="offers50">
              <section>
                <h2>Hiệu quả ưu đãi</h2>
                {[PiReceiptLight, PiTicketLight, PiLightningLight, PiCertificateLight].map((Icon, i) =>
                  row(
                    Icon,
                    names[i + 4],
                    [moneySource, 'Lượt áp dụng', 'Suất đã bán', ''][i],
                    fmt(sum(current, keys[i + 4])),
                    i,
                    ['orders', 'vouchers', 'promotions', 'credentials'][i],
                  ),
                )}
              </section>
            </div>
          </div>
        </>
      )}
    </main>
  );
}

function Distribution({ items }: { items: Data['distribution'] }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [exam, select] = useState<string>();
  const total = items.reduce((n, x) => n + x.count, 0);
  const rows = items.filter((x) => !exam || x.name === exam);
  return (
    <>
      <Ring
        items={items}
        show={(i) => {
          select(items[i]?.name);
          ref.current?.showModal();
        }}
      />
      <dialog ref={ref} aria-label="Chi tiết phân bổ lượt thi">
        <div className="line">
          <h2>{exam || 'Phân bổ lượt thi'}</h2>
          <button
            className="icon40"
            aria-label="Đóng"
            onClick={() => ref.current?.close()}
          >
            ×
          </button>
        </div>
        {rows.map((x) => (
          <div className="row50" key={x.name}>
            {x.name}
            <b>
              {fmt(x.count)} / {fmt(total)} lượt thi ·{' '}
              {fmt(Math.round((x.count * 1000) / total) / 10)}%
            </b>
          </div>
        ))}
        {!rows.length && <p>Chưa có bài thi được nộp trong kỳ.</p>}
        <a className="mint40" href="/admin/attempts">
          Quản lý lượt thi →
        </a>
      </dialog>
    </>
  );
}
