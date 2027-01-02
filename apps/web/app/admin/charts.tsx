import { positionMenu } from './menu-position';
import { useEffect, useRef, useState } from 'react';
import { colors, Icon } from './icons';
export type Day = {
  date: string;
  lessons: number;
  tests: number;
  courses: number;
  students: number;
  credentials: number;
};
export const fmt = (n: number) => n.toLocaleString('vi-VN');
export function Dot({ i }: { i: number }) {
  return (
    <i className="dot" style={{ background: colors[i % colors.length] }} />
  );
}
function curve(points: number[][]) {
  return points
    .map(([x, y], i) => {
      if (!i) return 'M' + x + ' ' + y;
      const [u, v] = points[i - 1],
        a = (x - u) * 0.42;
      return (
        'C' + (u + a) + ' ' + v + ' ' + (x - a) + ' ' + y + ' ' + x + ' ' + y
      );
    })
    .join(' ');
}
function Fill({ i }: { i: number }) {
  return (
    <defs>
      <linearGradient id={'f' + i} x2="0" y2="1">
        <stop stopColor={colors[i % 4]} stopOpacity=".22" />
        <stop offset="1" stopColor={colors[i % 4]} stopOpacity=".005" />
      </linearGradient>
    </defs>
  );
}
export function Spark({ values, i }: { values: number[]; i: number }) {
  const max = Math.max(1, ...values);
  const d = curve(
    values.map((v, j) => [(j * 98) / (values.length - 1), 39 - (35 * v) / max]),
  );
  return (
    <svg
      className="spark"
      viewBox="0 0 98 45"
      preserveAspectRatio="none"
      aria-hidden
    >
      <Fill i={i} />
      <path d={d + 'V45H0Z'} fill={'url(#f' + i + ')'} />
      <path d={d} stroke={colors[i]} strokeWidth="2.5" fill="none" />
    </svg>
  );
}
export function Select({
  items,
  value,
  change,
  white = false,
}: {
  items: string[];
  value: number;
  change: (i: number) => void;
  white?: boolean;
}) {
  const [open, set] = useState(false);
  return (
    <div
      className="menu14"
      onKeyDown={(e) => {
        if (e.key === 'Escape') set(false);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) set(false);
      }}
    >
      <button
        className={white ? 'btn white' : 'mini'}
        aria-expanded={open}
        onClick={() => set(!open)}
      >
        {white && <Icon n="cal" />}
        {items[value]}
        <Icon n="down" />
      </button>
      {open && (
        <div ref={positionMenu} className="pop">
          {items.map((s, i) => (
            <button
              key={s}
              className={value === i ? 'on' : ''}
              onClick={() => {
                set(false);
                change(i);
              }}
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
const series = ['Bài học hoàn thành', 'Lượt nộp bài thi'];
const short = (s: string) => s.slice(5).split('-').reverse().join('/');
export function Chart({ daily }: { daily: Day[] }) {
  const [hidden, hide] = useState(-1),
    [mode, choose] = useState(0),
    [tip, hover] = useState<number | null>(null);
  const el = useRef<HTMLDivElement>(null),
    [{ w, h }, size] = useState({ w: 600, h: 239 });
  useEffect(() => {
    const observer = new ResizeObserver(([e]) =>
      size({ w: e.contentRect.width, h: e.contentRect.height }),
    );
    observer.observe(el.current!);
    return () => observer.disconnect();
  }, []);
  const step = mode ? 7 : 1,
    n = Math.ceil(daily.length / step);
  const points = Array.from({ length: n }, (_, i) => {
    const a = daily.slice(i * step, (i + 1) * step);
    return {
      label: short(a[0].date) + (mode ? ' – ' + short(a.at(-1)!.date) : ''),
      values: [
        a.reduce((s, d) => s + d.lessons, 0),
        a.reduce((s, d) => s + d.tests, 0),
      ],
    };
  });
  const peak = Math.max(1, ...points.flatMap((p) => p.values)),
    unit = Math.pow(10, Math.max(0, Math.floor(Math.log10(peak / 4)))),
    max = Math.ceil(peak / 4 / unit) * unit * 4;
  const x = (i: number) => 46 + ((w - 66) * i) / Math.max(n - 1, 1),
    y = (v: number) => h - 26 - (v / max) * (h - 40);
  return (
    <section className="box">
      <div className="row14">
        <h2>Hoạt động học tập</h2>
        <Select
          value={mode}
          change={(i) => {
            choose(i);
            hover(null);
          }}
          items={['Theo ngày', 'Theo tuần']}
        />
      </div>
      <div className="legend">
        {series.map((s, j) => (
          <button
            key={s}
            aria-pressed={hidden !== j}
            style={{ opacity: hidden === j ? 0.45 : 1 }}
            onClick={() => hide(hidden === j ? -1 : j)}
          >
            <Dot i={j} />
            {s}
          </button>
        ))}
      </div>
      <div
        ref={el}
        className="chart"
        onPointerMove={(e) =>
          hover(
            Math.max(
              0,
              Math.min(
                n - 1,
                Math.round(
                  ((e.clientX -
                    e.currentTarget.getBoundingClientRect().left -
                    46) *
                    (n - 1)) /
                    (w - 66),
                ),
              ),
            ),
          )
        }
        onPointerLeave={() => hover(null)}
      >
        <svg aria-label="Hoạt động theo thời gian" role="img">
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i}>
              <text y={y((i * max) / 4) + 4} x="0">
                {fmt((max * i) / 4)}
              </text>
              <path
                d={'M46 ' + y((i * max) / 4) + 'H' + (w - 18)}
                stroke="#e4ece9"
                strokeDasharray="4 5"
              />
            </g>
          ))}
          {points.map(
            (p, i) =>
              i % Math.ceil(n / (w < 425 ? 4 : 7)) === 0 && (
                <text key={i} x={x(i)} y={h - 4} textAnchor="middle">
                  {p.label.slice(0, 5)}
                </text>
              ),
          )}
          {series.map((s, j) => {
            if (j === hidden) return null;
            const d = curve(points.map((p, i) => [x(i), y(p.values[j])]));
            return (
              <g key={j}>
                <Fill i={4 + j} />
                <path
                  d={d + 'V' + (h - 26) + 'H46Z'}
                  fill={'url(#f' + (4 + j) + ')'}
                />
                <path d={d} strokeWidth="3" stroke={colors[j]} fill="none" />
                {points.map(
                  (p, i) =>
                    (n <= 14 || tip === i) && (
                      <circle
                        key={i}
                        cx={x(i)}
                        cy={y(p.values[j])}
                        r={tip === i ? 6 : 4}
                        stroke={colors[j]}
                        strokeWidth={2.5}
                        fill="white"
                      />
                    ),
                )}
              </g>
            );
          })}
        </svg>
        {tip !== null && points[tip] && (
          <div
            className="tip"
            style={{
              top: 5,
              left: Math.max(0, Math.min(w - 198, x(tip) + 12)),
            }}
          >
            <small>{points[tip].label}</small>
            {series.map(
              (s, j) =>
                j !== hidden && (
                  <div key={s}>
                    <Dot i={j} />
                    {s}
                    <b>{fmt(points[tip].values[j])}</b>
                  </div>
                ),
            )}
          </div>
        )}
      </div>
    </section>
  );
}
export function Ring({
  items,
  show,
}: {
  items: { name: string; count: number }[];
  show: (i: number) => void;
}) {
  const total = items.reduce((s, it) => s + it.count, 0);
  return (
    <section className="box">
      <div className="row14">
        <h2>Phân bổ lượt thi</h2>
        <button
          className="link"
          aria-label="Chi tiết lượt thi"
          onClick={() => show(-1)}
        >
          <Icon n="arrow" />
        </button>
      </div>
      <div className="donut">
        <svg viewBox="0 0 120 120">
          <circle
            cx="60"
            cy="60"
            r="49"
            stroke="#eff4f1"
            fill="none"
            strokeWidth="16"
          />
          {items.map((it, i) => {
            const start =
                (items.slice(0, i).reduce((s, t) => s + t.count, 0) * 100) /
                total,
              v = (it.count * 100) / total;
            return (
              <circle
                key={it.name}
                cx="60"
                cy="60"
                r="49"
                fill="none"
                strokeWidth="16"
                pathLength="100"
                stroke={colors[i % colors.length]}
                strokeDasharray={
                  v -
                  (items.length === 1 ? 0 : Math.min(v * 0.1, 0.65)) +
                  ' 100'
                }
                strokeDashoffset={-start}
                onClick={() => show(i)}
              >
                <title>{it.name}</title>
              </circle>
            );
          })}
        </svg>
        <div className="center">
          <strong>{fmt(total)}</strong>
          <small>Lượt thi</small>
        </div>
      </div>
      <div className="dist">
        {items.map((it, i) => (
          <button key={it.name} onClick={() => show(i)}>
            <Dot i={i} />
            {it.name}
            <strong>{fmt(it.count)}</strong>
            <small>{Math.round((it.count * 100) / total)}%</small>
          </button>
        ))}
        {!total && <p>Chưa có bài thi được nộp trong kỳ.</p>}
      </div>
    </section>
  );
}
