import { PracticeTabs } from './practice-results';
import { useEffect, useState } from 'react';
import { request } from '../student/client';
import './stats.css';

type Daily = { date: string; reviews: number; cards: number };
type Stats = {
  since: string;
  until: string;
  cards: { total: number; due: number; new: number; scheduled: number };
  reviews: {
    total: number;
    by_rating: { again: number; hard: number; good: number; easy: number };
    good_or_easy_percentage: number | null;
  };
  daily: Daily[];
};
const metrics = [
  [
    'Tổng số thẻ',
    'total',
    '#ddf7ec',
    '#007b5d',
    'M7 5h14v16H7zM3 17V2h14M10 10h8m-8 5h5',
  ],
  [
    'Đến hạn ôn',
    'due',
    '#fff0df',
    '#d2660d',
    'M12 3a9 9 0 1 0 .01 0M12 7v5l4 2',
  ],
  [
    'Chưa học',
    'new',
    '#efeaff',
    '#7850db',
    'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5Q16 3 12 6v14',
  ],
  [
    'Đã lên lịch',
    'scheduled',
    '#e5f3ff',
    '#2775c9',
    'M3 5h18v16H3zM3 10h18M7 3v4m10-4v4M8 15l3 3 5-5',
  ],
] as const;

function dailySeries(data: Stats, days: number) {
  const byDate = new Map(data.daily.map((row) => [row.date, row]));
  const start = Date.parse(data.since);
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(start + index * 86400000).toISOString().slice(0, 10);
    return byDate.get(date) ?? { date, reviews: 0, cards: 0 };
  });
}
function label(date: string) {
  return date.slice(8) + '/' + date.slice(5, 7);
}

export function Statistics() {
  const [days, setDays] = useState(7);
  const [data, setData] = useState<Stats>();
  const [selected, select] = useState(6);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    request<Stats>('flashcards/stats?days=' + days)
      .then((result) => {
        if (current) setData(result);
      })
      .catch((err) => {
        if (current)
          setError(
            err instanceof Error ? err.message : 'Không tải được thống kê.',
          );
      });
    return () => {
      current = false;
    };
  }, [days, retry]);
  if (error)
    return (
      <div id="stats" role="alert">
        {error}{' '}
        <button
          onClick={() => {
            setError('');
            setRetry((n) => n + 1);
          }}
        >
          Thử lại
        </button>
      </div>
    );
  if (!data) return <p role="status">Đang tải thống kê…</p>;
  const rows = dailySeries(data, days);
  const peak = Math.max(1, ...rows.map((row) => row.reviews));
  const detail = rows[selected];
  const {
    total,
    by_rating: ratings,
    good_or_easy_percentage: percent,
  } = data.reviews;
  const remembered = ratings.good + ratings.easy;
  const spacing = days === 30 ? 5 : days === 14 ? 2 : 1;
  return (
    <div id="stats">
      <PracticeTabs>
      <div className="grid">
        {metrics.map(([name, key, bg, fg, path]) => (
          <article className="metric" key={key}>
            <i style={{ background: bg, color: fg }}>
              <svg
                aria-hidden="true"
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={path} />
              </svg>
            </i>
            <div>
              <small>{name}</small>
              <strong>{data.cards[key]}</strong>
            </div>
          </article>
        ))}
      </div>
      <div className="row period">
        <h2>Tiến độ ôn tập</h2>
        <a href="/flashcards/goal">Mục tiêu hằng ngày →</a>
        <a href="/flashcards/history">Lịch sử ôn tập →</a>
        <div>
          {[7, 14, 30].map((n) => (
            <button
              key={n}
              className={days === n ? 'active' : ''}
              aria-pressed={days === n}
              onClick={() => {
                if (days !== n) {
                  setData(undefined);
                  select(n - 1);
                  setDays(n);
                }
              }}
            >
              {n} ngày
            </button>
          ))}
        </div>
      </div>
      <div className="grid charts">
        <article>
          <div className="row">
            <h2>Lượt ôn mỗi ngày</h2>
            <strong>{total} lượt</strong>
          </div>
          <div id="bars" style={{ gap: days === 30 ? '1%' : '2%' }}>
            {rows.map((row, i) => (
              <button
                key={row.date}
                style={{
                  height: row.reviews
                    ? Math.max(2, (row.reviews / peak) * 100) + '%'
                    : '4px',
                  background: row.reviews ? undefined : '#cbded8',
                }}
                aria-label={label(row.date) + ' · ' + row.reviews + ' lượt ôn'}
                onClick={() => select(i)}
                onFocus={() => select(i)}
                onMouseEnter={() => select(i)}
              >
                {days === 7 && <b>{row.reviews}</b>}
                {i % spacing === 0 && <span>{label(row.date)}</span>}
              </button>
            ))}
          </div>
          <small aria-live="polite">
            {label(detail.date)} · {detail.reviews} lượt ôn trên {detail.cards}{' '}
            thẻ khác nhau
          </small>
        </article>
        <article>
          <h2>Kết quả tự đánh giá</h2>
          <div
            className="ring"
            style={{
              background:
                percent === null
                  ? '#e6f1ed'
                  : 'conic-gradient(#00a482 ' + percent + '%,#ffb463 0)',
            }}
          >
            <div>
              <strong>
                {percent === null ? '—' : Math.round(percent) + '%'}
              </strong>
              <small>{total ? 'Đã nhớ' : 'Chưa có lượt ôn'}</small>
            </div>
          </div>
          <div className="row legend">
            <span>
              <i className="dot" style={{ background: '#00a482' }} />
              Đã nhớ
            </span>
            <b>{remembered} lượt</b>
          </div>
          <div className="row legend">
            <span>
              <i className="dot" style={{ background: '#ffb463' }} />
              {ratings.hard ? 'Khó hoặc ôn lại' : 'Ôn lại'}
            </span>
            <b>{ratings.again + ratings.hard} lượt</b>
          </div>
        </article>
      </div>
      <article className="row footer26">
        <div>
          <h2>
            {data.cards.due
              ? data.cards.due + ' thẻ đến hạn ôn'
              : 'Chưa có thẻ đến hạn'}
          </h2>
          <small>
            {data.cards.due
              ? 'Tiếp tục ôn theo lịch của bạn.'
              : 'Bạn có thể bổ sung từ mới vào bộ thẻ.'}
          </small>
        </div>
        <a
          className="go"
          href={data.cards.due ? '/flashcards/review' : '/flashcards/manage'}
        >
          {data.cards.due ? 'Ôn tập ngay' : 'Flashcard của tôi'} →
        </a>
      </article>
      <small style={{ marginTop: 15 }}>Thống kê theo ngày UTC</small>
          </PracticeTabs>
    </div>
  );
}
