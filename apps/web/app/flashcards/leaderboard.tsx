import { TitleBadge, type LearnerTitle } from '../student/learner-title';
import { XpHistory } from './xp-history';
import { useState, useEffect, type CSSProperties } from 'react';
import { request } from '../student/client';
import './leaderboard.css';
type Player = { profile?: string | null; title?: LearnerTitle; level?: number; rank: number; name: string; xp: number; mine: boolean };
type Quest = {
  kind: 'review' | 'practice';
  period: 'day' | 'week';
  count: number;
  target: number;
  reward: number;
  done: boolean;
};
type Board = {
  progress: { title: LearnerTitle; quests: Quest[]; level: number; xp: number; earned: number; required: number; remaining: number };
  today: string;
  since: string | null;
  top: Player[];
  mine:
    | (Player & {
        above: number | null;
        reviews: number;
        correct: number;
        goals: number;
        bonus: number;
      })
    | null;
};
const periods = ['week', 'month', 'all'];
const fmt = (n: number) => n.toLocaleString('vi-VN');
const colors = [
  ['#dbf6ea', '#00745a'],
  ['#e5efff', '#29599a'],
  ['#f4e6ff', '#794bad'],
  ['#ffeadb', '#a84c14'],
  ['#ffe5ed', '#b44163'],
];
const tiers = [
  '#ffbf32,#ad6900,#fff4ca,#ffdf8e,118px',
  '#abc0d5,#657d99,#edf4ff,#d3e2f5,87px',
  '#ec9b69,#aa5023,#fff0df,#f9d0b0,65px',
];
function PlayerName({ player }: { player: Player }) {
  return player.profile ? <a className="profile42" href={'/learning-profile/' + player.profile}>{player.name}</a> : <>{player.name}</>;
}
function Avatar({ player }: { player: Player }) {
  const [background, color] = colors[(player.rank - 1) % colors.length];
  const letters = player.name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
  return (
    <span className="av" style={{ background, color }}>
      {letters}
    </span>
  );
}
export function Leaderboard() {
  const [period, setPeriod] = useState(0);
  const [details, show] = useState(false);
  const [retry, reload] = useState(0);
  const [error, warn] = useState('');
  const [board, load] = useState<Board>();
  useEffect(() => {
    let active = true;
    request<Board>('flashcards/leaderboard?period=' + periods[period])
      .then((data) => {
        if (active) load(data);
      })
      .catch((e) => {
        if (active) warn(e.message);
      });
    return () => {
      active = false;
    };
  }, [period, retry]);
  const progress = board?.progress;
  const mine = board?.mine;
  const above = mine?.above;
  const title = board
    ? [
        'Từ thứ Hai, ' +
          board.since?.split('-').reverse().join('/') +
          ' đến hôm nay',
        'Tháng ' + board.today.slice(5, 7) + ' năm ' + board.today.slice(0, 4),
        'Tích lũy từ khi tham gia',
      ][period]
    : '';
  return (
    <div id="stats" className="board35">
      {progress && (
        <article className="level36">
          <strong>Cấp {progress.level}</strong>
          <div>
            {progress.title && <TitleBadge title={progress.title} />}
            <div className="xp-summary">
              <b>{fmt(progress.xp)} XP tích lũy</b>
              <span>{fmt(progress.earned)} / {fmt(progress.required)} XP</span>
            </div>
            <progress aria-label="Tiến trình cấp độ" value={progress.earned} max={progress.required} />
            <small>Thêm {fmt(progress.remaining)} XP để lên cấp {progress.level + 1}</small>
            <a className="historyLink38" href="#xp-history">Lịch sử XP ↓</a>
          </div>
        </article>
      )}
      {progress?.quests && (
        <section id="quests" aria-label="Nhiệm vụ Flashcard">
          {(['day', 'week'] as const).map(period => (
            <article key={period}>
              <h2>{period === 'day' ? 'Nhiệm vụ hôm nay' : 'Nhiệm vụ tuần này'}</h2>
              <small>{period === 'day' ? 'Làm mới lúc 00:00 mỗi ngày' : 'Làm mới lúc 00:00 thứ Hai'} · Giờ Việt Nam</small>
              {progress.quests.filter(q => q.period === period).map(q => {
                const review = q.kind === 'review';
                const title = period === 'day'
                  ? (review ? 'Ôn ' : 'Trả lời đúng ') + q.target + ' thẻ khác nhau'
                  : (review ? 'Hoàn thành nhiệm vụ ôn thẻ' : 'Hoàn thành nhiệm vụ trả lời đúng') + ' trong ' + q.target + ' ngày';
                return (
                  <div key={q.kind} className="quest37">
                    <b>{title}</b>
                    <span className={q.done ? 'earned37' : ''}>{q.done ? '✓ Đã nhận ' : '+'}{q.reward} XP</span>
                    <progress aria-label={title} value={q.count} max={q.target} />
                    <small>{q.count} / {q.target}</small>
                    {!q.done && <a href={review ? '/flashcards/review' : '/flashcards/practice'}>
                      {review ? 'Ôn thẻ' : 'Luyện tập'} →
                    </a>}
                  </div>
                );
              })}
            </article>
          ))}
        </section>
      )}
      <article className="bar35">
        <div className="tabs35">
          {['Tuần này', 'Tháng này', 'Mọi thời gian'].map((label, i) => (
            <button
              key={label}
              className={i === period ? 'active' : ''}
              aria-pressed={i === period}
              onClick={() => {
                if (i !== period) {
                  warn('');
                  load(undefined);
                  setPeriod(i);
                }
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <small>{title}</small>
      </article>
      {error ? (
        <p role="alert">
          {error}{' '}
          <button
            onClick={() => {
              warn('');
              reload(retry + 1);
            }}
          >
            Thử lại
          </button>
        </p>
      ) : !board ? (
        <p role="status">Đang tải bảng xếp hạng…</p>
      ) : (
        <div className="layout35">
          <article>
            <h2>Top 10 học viên</h2>
            {!board.top.length && (
              <p>Chưa có học viên tích điểm trong kỳ này.</p>
            )}
            <div className="podium">
              {[1, 0, 2].map((i) => {
                const player = board.top[i];
                if (!player) return null;
                const [rim, deep, light, shade, size] = tiers[i].split(',');
                return (
                  <div
                    key={i}
                    className={'person ' + (i === 0 ? 'winner' : '')}
                    style={
                      {
                        gridColumn: [2, 1, 3][i],
                        gridRow: 1,
                        '--rim': rim,
                        '--deep': deep,
                        '--light': light,
                        '--shade': shade,
                        '--size': size,
                      } as CSSProperties
                    }
                  >
                    {i === 0 && (
                      <svg width="40" height="27" viewBox="0 0 40 27">
                        <path
                          fill="#ffb820"
                          d="M3 6l10 7 7-11 7 11 10-7-5 17H8Z"
                        />
                        <path
                          d="M9 25h22"
                          stroke="#d4860d"
                          strokeWidth="3"
                          strokeLinecap="round"
                        />
                        <circle cx="20" cy="15" r="3" fill="#fff6cd" />
                      </svg>
                    )}
                    <Avatar player={player} />
                    <b>
                      <PlayerName player={player} />
                      {player.mine ? ' (Bạn)' : ''}
                    </b>
                    {player.title && <TitleBadge title={player.title} />}
                    <strong>{fmt(player.xp)} XP</strong>
                    <div className="plinth">
                      <span>{player.rank}</span>
                    </div>
                  </div>
                );
              })}
            </div>
            {board.top.length > 3 && (
              <div className="rank35 head35">
                <span>Hạng</span>
                <span>Học viên</span>
                <span>Điểm XP</span>
              </div>
            )}
            {board.top.slice(3).map((player) => (
              <div
                key={player.rank}
                className={'rank35 ' + (player.mine ? 'me35' : '')}
              >
                <span>{player.rank}</span>
                <span className="row" style={{ justifyContent: 'flex-start' }}>
                  <Avatar player={player} />
                  <span className="name39">
                    <PlayerName player={player} />
                    {player.title && <TitleBadge title={player.title} />}
                  </span>
                  {player.mine && <i className="badge35">Bạn</i>}
                </span>
                <span>{fmt(player.xp)} XP</span>
              </div>
            ))}
          </article>
          <aside>
            <article className="mine35">
              <h2>Thứ hạng của bạn</h2>
              <div className="row" aria-live="polite">
                <strong>{mine ? '#' + mine.rank : '—'}</strong>
                <b>{fmt(mine?.xp ?? 0)} XP</b>
              </div>
              <div className="track35">
                <i
                  style={{
                    width: !mine
                      ? '0%'
                      : above == null
                        ? '100%'
                        : (mine.xp / (above + 1)) * 100 + '%',
                  }}
                />
              </div>
              <p>
                {!mine
                  ? 'Tích điểm đầu tiên để được xếp hạng.'
                  : above == null
                    ? 'Bạn đang dẫn đầu bảng xếp hạng!'
                    : 'Cần thêm ' +
                      fmt(above - mine.xp + 1) +
                      ' XP để vượt hạng ' +
                      (mine.rank - 1) +
                      '.'}
              </p>
              <a className="go" href="/flashcards/practice">
                Luyện tập ngay →
              </a>
            </article>
            <article>
              <h2>Cách tích điểm XP</h2>
              <div className="rule35">
                <span>Ôn một thẻ đến hạn</span>
                <b>+2 XP</b>
              </div>
              <div className="rule35">
                <span>Trả lời đúng khi luyện tập</span>
                <b>+3 XP</b>
              </div>
              <div className="rule35">
                <span>Đạt mục tiêu ngày</span>
                <b>+10 XP</b>
              </div>
              <small>
                XP nhiệm vụ được cộng tự động khi hoàn thành. Mỗi thẻ chỉ nhận điểm một lần cho từng hoạt động trong ngày.
              </small>
              <button
                id="rules35"
                aria-expanded={details}
                onClick={() => show(!details)}
              >
                {details ? 'Thu gọn' : 'Xem cách tính điểm'}
              </button>
              {details && (
                <small id="formula35">
                  {fmt(mine?.reviews ?? 0)} thẻ ôn × 2 +{' '}
                  {fmt(mine?.correct ?? 0)} câu đúng × 3 +{' '}
                  {fmt(mine?.goals ?? 0)} ngày đạt mục tiêu × 10 + {fmt(mine?.bonus ?? 0)} XP nhiệm vụ ={' '}
                  {fmt(mine?.xp ?? 0)} XP.
                </small>
              )}
            </article>
          </aside>
        </div>
      )}
      <XpHistory />
      <div className="row foot35">
        <small>Giờ Việt Nam</small>
        <a href="/flashcards/achievements">Thành tích và huy hiệu →</a>
      </div>
    </div>
  );
}
