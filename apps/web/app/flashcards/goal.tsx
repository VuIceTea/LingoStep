import { useState, useEffect } from 'react';
import { request } from '../student/client';
import './goal.css';

type Progress = {
  today: string;
  target: number;
  best: number;
  streak: number;
  goals: { day: string; target: number }[];
  daily: { day: string; count: number }[];
};
const DAY = 86400000;
const format = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'UTC',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
export function Goal() {
  const [data, load] = useState<Progress>();
  const [amount, change] = useState('');
  const [selected, select] = useState(0);
  const [busy, wait] = useState(false);
  const [message, notify] = useState('');
  const [retry, reload] = useState(0);
  useEffect(() => {
    let active = true;
    request<Progress>('flashcards/goal')
      .then((result) => {
        if (!active) return;
        load(result);
        change(String(result.target));
        select(Date.parse(result.today));
      })
      .catch((e) => {
        if (active) notify(e.message);
      });
    return () => {
      active = false;
    };
  }, [retry]);
  if (!data)
    return message ? (
      <p role="alert">
        {message}{' '}
        <button
          onClick={() => {
            notify('');
            reload(retry + 1);
          }}
        >
          Thử lại
        </button>
      </p>
    ) : (
      <p>Đang tải mục tiêu…</p>
    );
  const today = Date.parse(data.today);
  const counts = new Map(
    data.daily.map((row) => [Date.parse(row.day), row.count]),
  );
  const goals = [...data.goals].reverse();
  const target = (t: number) =>
    goals.find((row) => Date.parse(row.day) <= t)?.target ?? 20;
  const count = counts.get(today) ?? 0;
  const rate = Math.min(100, (100 * count) / data.target);
  const current = new Date(selected);
  const month = current.getUTCMonth(),
    year = current.getUTCFullYear();
  const first = Date.UTC(year, month, 1);
  const end = Date.UTC(year, month + 1, 1);
  const oldest = Math.min(
    Date.parse(data.daily[0]?.day ?? data.today),
    Date.parse(data.goals[0]?.day ?? data.today),
    Date.UTC(
      new Date(today).getUTCFullYear(),
      new Date(today).getUTCMonth() - 2,
      1,
    ),
  );
  const selectedCount = counts.get(selected) ?? 0;
  async function save() {
    if (busy) return;
    wait(true);
    notify('');
    try {
      const result = await request<Progress>('flashcards/goal', 'PUT', {
        target: Number(amount),
      });
      load(result);
      select(Date.parse(result.today));
      change(String(result.target));
      notify('Đã lưu mục tiêu từ hôm nay.');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Không lưu được mục tiêu.');
    } finally {
      wait(false);
    }
  }
  return (
    <div id="stats" className="goal31">
      <div className="goals">
        <article className="panel">
          <div className="lead31">
            <span className="icon31">
              <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
              >
                <circle cx="12" cy="12" r="9" />
                <circle cx="12" cy="12" r="5" />
                <path d="M12 12l8-8m-2 0h2v2" />
              </svg>
            </span>
            <div>
              <h2>Mục tiêu hôm nay</h2>
              <small id="today31">{format.format(today)}</small>
            </div>
          </div>
          <div className="center31">
            <div className="dial">
              <svg viewBox="0 0 200 200" fill="none" strokeWidth="14">
                <defs>
                  <linearGradient id="mint31">
                    <stop stopColor="#008067" />
                    <stop offset="1" stopColor="#29d7a6" />
                  </linearGradient>
                </defs>
                <circle cx="100" cy="100" r="90" stroke="#e4f5ef" />
                <circle
                  id="arc"
                  strokeDasharray={rate + ' 100'}
                  opacity={rate ? 1 : 0}
                  cx="100"
                  cy="100"
                  r="90"
                  stroke="url(#mint31)"
                  strokeLinecap="round"
                  pathLength="100"
                />
              </svg>
              <div>
                <strong id="pct31">{Math.floor(rate)}%</strong>
                <small id="count31">
                  {count} / {data.target} thẻ
                </small>
              </div>
            </div>
            <b id="left31">
              {count >= data.target
                ? 'Bạn đã hoàn thành mục tiêu hôm nay!'
                : 'Còn ' + (data.target - count) + ' thẻ nữa để đạt mục tiêu'}
            </b>
            <br />
            <a href="/flashcards/review" className="go">
              Ôn tập ngay <span>→</span>
            </a>
          </div>
          <form
            id="goal31"
            className="soft31"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <b>Đặt mục tiêu mỗi ngày</b>
            <div className="presets">
              {[10, 20, 30, 50].map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={busy}
                  aria-pressed={Number(amount) === n}
                  onClick={() => {
                    change(String(n));
                    notify('');
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
            <div className="entry31">
              <input
                type="number"
                id="amount31"
                required
                min="1"
                max="500"
                disabled={busy}
                value={amount}
                onChange={(e) => {
                  change(e.target.value);
                  notify('');
                }}
                aria-label="Số thẻ mỗi ngày"
              />
              <label htmlFor="amount31">thẻ/ngày</label>
              <button disabled={busy} className="save31">
                {busy ? 'Đang lưu…' : 'Lưu mục tiêu'}
              </button>
            </div>
            <div id="msg31" role="status">
              {message}
            </div>
          </form>
          <small style={{ marginTop: 14 }}>
            Mỗi thẻ được tính một lần trong ngày, kể cả khi bạn vừa ôn vừa luyện
            tập.
          </small>
        </article>
        <article className="panel">
          <div className="lead31">
            <span className="icon31" style={{ background: '#fff0dc' }}>
              <svg width="27" height="30" viewBox="0 0 30 34">
                <defs>
                  <linearGradient id="fire31" x2="0" y2="1">
                    <stop stopColor="#ffae30" />
                    <stop offset="1" stopColor="#f65321" />
                  </linearGradient>
                </defs>
                <path
                  fill="url(#fire31)"
                  d="M14 1C20 4 25 10 23 15Q26 14 27 10C34 23 25 32 15 32S-2 23 5 11Q6 16 10 16C7 10 15 9 14 1"
                />
                <path
                  fill="#ffdf78"
                  d="M15 31C6 30 9 22 13 19Q12 22 15 23L18 16C25 26 20 31 15 31"
                />
              </svg>
            </span>
            <h2>Chuỗi ngày học</h2>
          </div>
          <div className="streak31">
            <div>
              <small>Hiện tại</small>
              <strong id="streak31">{data.streak} ngày</strong>
            </div>
            <div>
              <small>Kỷ lục</small>
              <strong id="best31">{data.best} ngày</strong>
            </div>
          </div>
          <div className="row">
            <b>
              Tháng {month + 1}, {year}
            </b>
            <div className="arrows">
              <button
                disabled={first <= oldest}
                onClick={() => select(first - DAY)}
                aria-label="Tháng trước"
              >
                ‹
              </button>
              <button
                disabled={end > today}
                onClick={() =>
                  select(Math.min(today, Date.UTC(year, month + 2, 0)))
                }
                aria-label="Tháng sau"
              >
                ›
              </button>
            </div>
          </div>
          <div className="calendar31">
            {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => (
              <small key={d}>{d}</small>
            ))}
            {Array.from({ length: (end - first) / DAY }, (_, i) => {
              const t = first + i * DAY;
              const value = counts.get(t) ?? 0;
              return (
                <button
                  key={t}
                  style={
                    i === 0
                      ? {
                          gridColumnStart:
                            ((new Date(first).getUTCDay() + 6) % 7) + 1,
                        }
                      : undefined
                  }
                  disabled={t > today}
                  aria-pressed={selected === t}
                  aria-label={format.format(t)}
                  onClick={() => select(t)}
                  className={value >= target(t) ? 'met' : value ? 'some' : ''}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
          <div className="key31">
            <span>
              <i style={{ background: '#008569' }}></i>Đạt mục tiêu
            </span>
            <span>
              <i style={{ background: '#ffc678' }}></i>Đã học
            </span>
            <span>
              <i style={{ background: '#e3ece9' }}></i>Chưa học
            </span>
          </div>
          <div className="info31" id="info31" aria-live="polite">
            {selected === today ? 'Hôm nay' : format.format(selected)} ·{' '}
            {selectedCount} / {target(selected)} thẻ ·{' '}
            {selectedCount >= target(selected)
              ? 'Đã hoàn thành'
              : selectedCount
                ? 'Chưa đạt mục tiêu'
                : 'Chưa học'}
          </div>
          <small style={{ marginTop: 12 }}>
            Đạt mục tiêu mỗi ngày để duy trì chuỗi. Bạn có đến hết hôm nay để
            nối tiếp chuỗi hôm qua.
          </small>
        </article>
      </div>
      <div className="foot31">
        <small>Giờ Việt Nam · Mục tiêu mới áp dụng từ hôm nay</small>
        <a href="/notifications/settings">Cài đặt giờ nhắc →</a>
        <a href="/flashcards/achievements">Thành tích và huy hiệu →</a>
        <a href="/flashcards/stats">Xem thống kê Flashcard →</a>
      </div>
    </div>
  );
}
