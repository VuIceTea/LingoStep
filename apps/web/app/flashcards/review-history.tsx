import { PracticeTabs } from './practice-results';
import { Fragment, useEffect, useState } from 'react';
import { request } from '../student/client';
import type { Card } from './study';
import './history.css';

const ratings = { good: 'Đã nhớ', again: 'Ôn lại', hard: 'Khó', easy: 'Dễ' };
type Review = {
  id: string;
  flashcard_id: string;
  reviewed_at: string;
  due_at: string;
  rating: keyof typeof ratings;
};
type HistoryData = {
  now: string;
  reviews: Review[];
  cards: Pick<
    Card,
    'id' | 'front' | 'back' | 'phonetic' | 'example' | 'deck_id'
  >[];
  decks: { id: string; name: string }[];
};
const zone = 'Asia/Ho_Chi_Minh';
const date = new Intl.DateTimeFormat('vi-VN', {
  timeZone: zone,
  day: '2-digit',
  month: '2-digit',
});
const clock = new Intl.DateTimeFormat('vi-VN', {
  timeZone: zone,
  hour: '2-digit',
  minute: '2-digit',
});
const day = 86400000;
function localDay(time: number) {
  return Math.floor((time + 7 * 3600000) / day);
}
function glyph(path: string) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}
function badge(rating: Review['rating']) {
  const again = rating === 'again' || rating === 'hard';
  return (
    <span className={'status ' + (again ? 'again' : '')}>
      {glyph(again ? 'M4 10a8 8 0 1 1 1 7M4 4v6h6' : 'M5 12l4 4 10-10')}
      {ratings[rating]}
    </span>
  );
}
function Details({ id }: { id: string }) {
  const [rows, setRows] = useState<Review[]>();
  const [error, warn] = useState('');
  useEffect(() => {
    let active = true;
    request<Review[]>('flashcards/' + id + '/reviews')
      .then((result) => {
        if (active) setRows(result);
      })
      .catch((e) => {
        if (active) warn(e.message);
      });
    return () => {
      active = false;
    };
  }, [id]);
  if (!rows) return <p>{error || 'Đang tải lịch sử…'}</p>;
  return (
    <>
      <b>{rows.length === 20 ? '20 lượt ôn gần nhất' : 'Lịch sử ôn từ này'}</b>
      {rows.map((item) => (
        <div className="row" key={item.id}>
          {date.format(Date.parse(item.reviewed_at))} ·{' '}
          {clock.format(Date.parse(item.reviewed_at))}
          {badge(item.rating)}
        </div>
      ))}
    </>
  );
}
export function ReviewHistory() {
  const [data, load] = useState<HistoryData>();
  const [error, warn] = useState('');
  const [attempt, retry] = useState(0);
  const [days, period] = useState(7);
  const [query, search] = useState('');
  const [deck, choose] = useState('');
  const [rating, rate] = useState('');
  const [opened, expand] = useState('');
  const [limit, show] = useState(30);
  function reset() {
    expand('');
    show(30);
  }
  useEffect(() => {
    let active = true;
    request<HistoryData>('flashcards/history')
      .then((result) => {
        if (active) load(result);
      })
      .catch((e) => {
        if (active) warn(e.message);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  if (error)
    return (
      <div id="stats" role="alert">
        {error}{' '}
        <button
          onClick={() => {
            warn('');
            retry(attempt + 1);
          }}
        >
          Thử lại
        </button>
      </div>
    );
  if (!data) return <p>Đang tải lịch sử…</p>;
  const cards = new Map(data.cards.map((c) => [c.id, c]));
  const decks = new Map(data.decks.map((d) => [d.id, d.name]));
  const today = localDay(Date.parse(data.now));
  const term = query.trim().toLocaleLowerCase();
  const items = data.reviews.filter((r) => {
    const c = cards.get(r.flashcard_id);
    return (
      c &&
      today - localDay(Date.parse(r.reviewed_at)) < days &&
      (!deck || (c.deck_id ?? 'loose') === deck) &&
      (!rating || r.rating === rating) &&
      (c.front + ' ' + c.back).toLocaleLowerCase().includes(term)
    );
  });
  return (
    <div id="stats" className="history27">
      <PracticeTabs history>
      <article>
        <div className="row">
          <h2>Lượt ôn gần đây</h2>
          <div className="period">
            {[7, 14, 30].map((n) => (
              <button
                key={n}
                className={days === n ? 'active' : ''}
                aria-pressed={days === n}
                onClick={() => {
                  period(n);
                  reset();
                }}
              >
                {n} ngày
              </button>
            ))}
          </div>
        </div>
        <div className="tools">
          <label className="search">
            {glyph('M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6')}
            <input
              type="search"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                reset();
              }}
              placeholder="Tìm từ hoặc nghĩa tiếng Việt..."
              aria-label="Tìm từ hoặc nghĩa"
            />
          </label>
          <select
            aria-label="Bộ thẻ"
            value={deck}
            onChange={(e) => {
              choose(e.target.value);
              reset();
            }}
          >
            <option value="">Tất cả bộ thẻ</option>
            {data.decks.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
            {data.cards.some((c) => !c.deck_id) && (
              <option value="loose">Thẻ chưa phân bộ</option>
            )}
          </select>
          <select
            aria-label="Đánh giá"
            value={rating}
            onChange={(e) => {
              rate(e.target.value);
              reset();
            }}
          >
            <option value="">Tất cả đánh giá</option>
            {Object.entries(ratings).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="record head">
          <span>Từ vựng</span>
          <span>Giờ ôn</span>
          <span>Đánh giá</span>
          <span>Lịch hẹn sau lượt ôn</span>
        </div>
        {!items.length && <p>Không tìm thấy lượt ôn phù hợp.</p>}
        {items.slice(0, limit).map((r, i) => {
          const c = cards.get(r.flashcard_id)!;
          const name = decks.get(c.deck_id ?? '') ?? 'Thẻ chưa phân bộ';
          const time = Date.parse(r.reviewed_at),
            due = Date.parse(r.due_at);
          const age = today - localDay(time);
          const active = opened === r.id;
          const kind = /toeic/i.test(name) ? 0 : /du lịch/i.test(name) ? 2 : 1;
          return (
            <Fragment key={r.id}>
              {(!i ||
                localDay(Date.parse(items[i - 1].reviewed_at)) !==
                  localDay(time)) && (
                <div className="day">
                  {age === 0 ? 'Hôm nay · ' : age === 1 ? 'Hôm qua · ' : ''}
                  {date.format(time)}
                </div>
              )}
              <button
                className="record"
                aria-expanded={active}
                onClick={() => expand(active ? '' : r.id)}
              >
                <span className="word">
                  <i className={'kind' + kind}>
                    {glyph(
                      [
                        'M3 7h18v13H3zM8 7V4h8v3M3 12q9 5 18 0',
                        'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5Q16 3 12 6v14',
                        'M2 13l8-3V4l2-2 2 2v6l8 3v2l-8-1v5l3 2H7l3-2v-5l-8 1Z',
                      ][kind],
                    )}
                  </i>
                  <span>
                    <b>{c.front}</b>
                    <small>{c.back}</small>
                  </span>
                </span>
                <span className="when">{clock.format(time)}</span>
                {badge(r.rating)}
                <span className="next">
                  {date.format(due)} · {clock.format(due)}
                </span>
                {glyph(active ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6')}
              </button>
              {active && (
                <div className="detail">
                  <b>
                    {c.front}　{c.phonetic}
                  </b>
                  <small>{name}</small>
                  <p>{c.example}</p>
                  <Details id={c.id} />
                </div>
              )}
            </Fragment>
          );
        })}
        {limit < items.length && (
          <button onClick={() => show(limit + 30)}>Xem thêm</button>
        )}
        <div className="row" style={{ marginTop: 20 }}>
          <small aria-live="polite">
            {items.length} lượt ôn ·{' '}
            {new Set(items.map((r) => r.flashcard_id)).size} thẻ
          </small>
          <div className="nav27">
            <a href="/flashcards/stats">Xem thống kê</a>
            <a className="go" href="/flashcards/review">
              Ôn tập ngay →
            </a>
          </div>
        </div>
      </article>
      <small style={{ marginTop: 14 }}>Giờ Việt Nam</small>
          </PracticeTabs>
    </div>
  );
}
