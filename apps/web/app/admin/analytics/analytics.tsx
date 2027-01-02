'use client';
import { positionMenu } from '../menu-position';
import { useEffect, useState, type CSSProperties } from 'react';
import { Icon } from '../icons';
import './analytics.css';
const path = '/api/auth/admin-analytics?period=';
const periods = {
  '7': '7 ngày qua',
  '30': '30 ngày qua',
  '12m': '12 tháng qua',
};
type Period = keyof typeof periods;
type Counts = {
  enrolled: number;
  lessons: number;
  tests: number;
  revenue: number;
};
type Data = {
  from: string;
  end: string;
  current: Counts;
  prior: Counts;
  series: (Counts & { day: string })[];
  courses: {
    title: string;
    enrolled: number;
    completed: number;
    revenue: number;
  }[];
};
const fmt = (v: number) =>
  v.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const date = (v: string) => v.split('-').reverse().join('/');
function Chart({
  series,
  metric,
  period,
}: {
  series: Data['series'];
  metric: 'lessons' | 'tests' | 'revenue';
  period: Period;
}) {
  const [pin, setPin] = useState<number | null>(null),
    [hover, setHover] = useState<number | null>(null);
  const selected = hover ?? pin ?? series.length - 1,
    bar = metric === 'revenue',
    scale = bar ? 1000000 : 1;
  const vs = series.map((r) => r[metric]),
    max = Math.max(
      4 * scale,
      Math.ceil(Math.max(...vs) / 4 / scale) * 4 * scale,
    );
  const min = Math.min(0, Math.floor(Math.min(...vs) / 4 / scale) * 4 * scale),
    zero = 184 + (160 * min) / (max - min);
  const x = (i: number) => 54 + (i * 420) / (vs.length - 1),
    y = (i: number) => 184 - (160 * (vs[i] - min)) / (max - min);
  const pts = vs.map((_, i) => x(i) + ',' + y(i)).join(' ');
  const label = (i: number) =>
    period === '12m'
      ? 'T' + Number(series[i].day.slice(5, 7))
      : date(series[i].day).slice(0, 5);
  const value = (i: number) => fmt(vs[i]) + (bar ? ' ₫' : '');
  return (
    <>
      <p className="hint" aria-live="polite">
        {period === '30' ? '3 ngày từ ' : ''}
        {period === '12m'
          ? date(series[selected].day).slice(3)
          : date(series[selected].day)}{' '}
        · <b className={bar ? 'red' : ''}>{value(selected)}</b>
        {bar ? '' : metric === 'tests' ? ' lượt thi' : ' bài học hoàn thành'}
      </p>
      <div className="v23">
        <svg
          className="plot"
          viewBox="0 0 520 218"
          onMouseLeave={() => setHover(null)}
        >
          <defs>
            <linearGradient id="mint23" x2="0" y2="1">
              <stop stopColor="#29d1a5" stopOpacity=".32" />
              <stop offset="1" stopColor="#29d1a5" stopOpacity=".01" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i}>
              <path
                stroke="#dfece8"
                strokeDasharray="4 4"
                d={'M44 ' + (184 - i * 40) + 'h456'}
              />
              <text x="40" textAnchor="end" y={188 - i * 40}>
                {fmt((min + ((max - min) * i) / 4) / scale)}
              </text>
            </g>
          ))}
          {!bar && (
            <>
              <polygon
                points={'54,184 ' + pts + ' 474,184'}
                fill="url(#mint23)"
              />
              <polyline
                fill="none"
                stroke="#00a581"
                strokeWidth="3.5"
                points={pts}
              />
            </>
          )}
          {vs.map((_, i) => (
            <g
              key={i}
              tabIndex={0}
              role="button"
              aria-label={date(series[i].day) + ' ' + value(i)}
              aria-pressed={i === pin}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setPin(i)}
              onClick={() => setPin(i)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setPin(i);
                }
              }}
            >
              <rect x={x(i) - 18} width="36" height="218" fill="transparent" />
              <path
                className="guide"
                d={'M' + x(i) + ' 15V184'}
                stroke={i === selected ? '#acd6cc' : 'transparent'}
                strokeDasharray="4"
              />
              {bar ? (
                <rect
                  rx="6"
                  x={x(i) - 12}
                  y={Math.min(zero, y(i))}
                  width="24"
                  height={Math.abs(zero - y(i))}
                  fill={
                    vs[i] < 0
                      ? '#cd3344'
                      : selected === i
                        ? '#6643d8'
                        : '#a897f5'
                  }
                />
              ) : (
                <circle
                  cx={x(i)}
                  cy={y(i)}
                  r={i === selected ? 7 : 5}
                  fill={i === selected ? '#00a581' : 'white'}
                  stroke="#00a581"
                  strokeWidth="3"
                />
              )}
              <text textAnchor="middle" y="207" x={x(i)}>
                {label(i)}
              </text>
            </g>
          ))}
        </svg>
        {(hover !== null || pin !== null) && (
          <output
            className={bar ? 'red' : ''}
            style={{
              left: 'clamp(70px,' + x(selected) / 5.2 + '%,100% - 70px)',
              top: y(selected) / 2.18 + '%',
            }}
          >
            {value(selected)}
          </output>
        )}
      </div>
    </>
  );
}

export default function Analytics() {
  const [source, sourceSet] = useState('real'),
    labelMoney = source === 'real' ? 'Thực thu' : 'VNPay Sandbox',
    [period, setPeriod] = useState<Period>('30'),
    [data, set] = useState<Data>(),
    [metric, change] = useState<'lessons' | 'tests'>('lessons'),
    [q, search] = useState(''),
    [open, toggle] = useState(false),
    [error, fail] = useState(''),
    [busy, wait] = useState(false);
  useEffect(() => {
    const handler = (e: Event) =>
      search(String((e as CustomEvent).detail).slice(0, 200));
    window.addEventListener('admin-search', handler);
    return () => window.removeEventListener('admin-search', handler);
  }, []);
  useEffect(() => {
    const ctrl = new AbortController();
    set(undefined);
    fail('');
    fetch(path + period + '&source=' + source, { signal: ctrl.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const d = await r.json();
        if (!ctrl.signal.aborted) set(d);
      })
      .catch(() => {
        if (!ctrl.signal.aborted)
          fail(
            'Không tải được báo cáo. Hãy kiểm tra quyền Dashboard và thử lại.',
          );
      });
    return () => ctrl.abort();
  }, [period, source]);
  async function download() {
    wait(true);
    fail('');
    try {
      const r = await fetch(
        path +
          period +
          '&source=' +
          source +
          '&excel=1&q=' +
          encodeURIComponent(q),
      );
      if (!r.ok) throw Error();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(await r.blob());
      a.download = 'LingoStep-' + period + '.xlsx';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch {
      fail('Không xuất được Excel. Vui lòng thử lại.');
    } finally {
      wait(false);
    }
  }
  const rows =
    data?.courses.filter((r) =>
      r.title.toLowerCase().includes(q.trim().toLowerCase()),
    ) ?? [];
  return (
    <main id="reports">
      <div className="title">
        <div>
          <h1>Báo cáo và thống kê</h1>
          <p>Theo dõi hoạt động học tập và doanh thu theo thời gian.</p>
        </div>
        <div className="r23">
          <div className="seg20">
            {['real', 'sandbox'].map((s) => (
              <button
                key={s}
                aria-pressed={source === s}
                onClick={() => sourceSet(s)}
              >
                {s === 'real' ? 'Thực thu' : 'Sandbox'}
              </button>
            ))}
          </div>
          <div
            className="picks"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) toggle(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') toggle(false);
            }}
          >
            <button
              className="btn"
              aria-expanded={open}
              onClick={() => toggle(!open)}
            >
              <Icon n="cal23" />
              {periods[period]}
              <Icon n="down" />
            </button>
            {open && (
              <div ref={positionMenu}>
                {(Object.keys(periods) as Period[]).map((p) => (
                  <button
                    className={period === p ? 'on' : ''}
                    key={p}
                    onClick={() => {
                      setPeriod(p);
                      toggle(false);
                    }}
                  >
                    {periods[p]}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            className="btn solid"
            disabled={!data || busy}
            onClick={download}
          >
            <Icon n="download" />
            {busy ? 'Đang xuất…' : 'Xuất Excel'}
          </button>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {!data ? (
        !error && <p>Đang tải báo cáo…</p>
      ) : (
        <>
          <div className="rack">
            {(['enrolled', 'lessons', 'tests', 'revenue'] as const).map(
              (k, i) => {
                const v = data.current[k],
                  old = data.prior[k],
                  diff = v - old;
                return (
                  <section
                    key={k}
                    style={
                      {
                        '--t': ['#008b70', '#7952d8', '#2879dc', '#e77b1a'][i],
                      } as CSSProperties
                    }
                  >
                    <div className="k">
                      <i>
                        <Icon
                          n={(['users', 'book', 'test', 'cash23'] as const)[i]}
                        />
                      </i>
                      {
                        [
                          'Lượt ghi danh',
                          'Bài học hoàn thành',
                          'Lượt làm bài thi',
                          labelMoney,
                        ][i]
                      }
                    </div>
                    <strong className={i === 3 ? 'red' : ''}>
                      {fmt(v)}
                      {i === 3 ? ' ₫' : ''}
                    </strong>
                    <small title={'Kỳ trước: ' + fmt(old)}>
                      <b
                        className={diff < 0 ? 'red' : ''}
                        style={!diff ? { color: 'inherit' } : undefined}
                      >
                        {!diff
                          ? '0%'
                          : (diff > 0 ? '↗ ' : '↘ ') +
                            (old
                              ? fmt((Math.abs(diff) * 100) / old) + '%'
                              : 'Mới')}
                      </b>{' '}
                      so với kỳ trước
                    </small>
                  </section>
                );
              },
            )}
          </div>
          <div className="graphs">
            <section>
              <div className="r23">
                <h2>Hoạt động học tập</h2>
                <div className="seg20">
                  {(['lessons', 'tests'] as const).map((k) => (
                    <button
                      key={k}
                      aria-pressed={metric === k}
                      onClick={() => change(k)}
                    >
                      {k === 'tests' ? 'Lượt thi' : 'Bài học'}
                    </button>
                  ))}
                </div>
              </div>
              <Chart
                key={metric + period}
                metric={metric}
                period={period}
                series={data.series}
              />
            </section>
            <section>
              <div className="r23">
                <h2>{labelMoney}</h2>
                <small>Triệu đồng</small>
              </div>
              <Chart
                key={period}
                metric="revenue"
                period={period}
                series={data.series}
              />
            </section>
          </div>
          <section>
            <div className="r23">
              <h2>Hiệu quả khóa học</h2>
              <input
                type="search"
                aria-label="Lọc khóa học"
                className="search23"
                value={q}
                maxLength={200}
                placeholder="Tìm khóa học…"
                onChange={(e) => search(e.target.value)}
              />
              <small>
                {date(data.from)} – {date(data.end)}
              </small>
            </div>
            <div className="scroll23">
              <table>
                <thead>
                  <tr>
                    {[
                      'Khóa học',
                      'Ghi danh',
                      'Hoàn thành',
                      'Tỷ lệ hoàn thành',
                      labelMoney,
                    ].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const pct = r.enrolled
                      ? Math.round((100 * r.completed) / r.enrolled)
                      : 0;
                    return (
                      <tr key={i}>
                        <td>{r.title}</td>
                        <td>{fmt(r.enrolled)}</td>
                        <td>{fmt(r.completed)}</td>
                        <td>
                          <progress max={100} value={pct} />
                          {pct}%
                        </td>
                        <td>{fmt(r.revenue)} ₫</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!rows.length && <p>Không có khóa học phù hợp.</p>}
            </div>
          </section>
          <p className="hint">
            {source === 'real'
              ? 'Thực thu = số tiền đã thu trừ số tiền đã hoàn trong kỳ, không tính Sandbox.'
              : 'Tiền thử nghiệm VNPay Sandbox. Bộ lọc chỉ áp dụng cho số tiền.'}
          </p>
        </>
      )}
    </main>
  );
}
