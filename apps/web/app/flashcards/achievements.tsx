import { useState, useEffect, useRef } from 'react';
import { request } from '../student/client';
import './achievements.css';
import {Medal,info,type Badge} from './medal';
type Result = { streak: number; badges: Badge[] };
function Progress({ badge }: { badge: Badge }) {
  return badge.earnedOn ? (
    <span className="done33">✓ Đã đạt</span>
  ) : (
    <>
      <span className="line33">
        <i style={{ width: (badge.value / badge.goal) * 100 + '%' }} />
      </span>
      <small>
        {badge.value.toLocaleString('vi-VN')} /{' '}
        {badge.goal.toLocaleString('vi-VN')} {info[badge.code].unit}
      </small>
    </>
  );
}
export function Achievements() {
  const [data, setData] = useState<Result>();
  const [error, warn] = useState('');
  const [tab, setTab] = useState(0);
  const [selected, select] = useState<Badge>();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let active = true;
    function refresh() {
    void request<Result>('flashcards/achievements')
      .then((result) => {
        if (active) setData(result);
      })
      .catch((e) => {
        if (active) warn(e.message);
      });
    }
    refresh();
    window.addEventListener('notifications-changed',refresh);
    return () => {
      window.removeEventListener('notifications-changed',refresh);
      active = false;
    };
  }, []);
  if (error)
    return (
      <p role="alert">
        {error} <button onClick={() => location.reload()}>Thử lại</button>
      </p>
    );
  if (!data) return <p>Đang tải thành tích…</p>;
  const all = data.badges;
  const earned = all.filter((b) => b.earnedOn);
  const pending = all.filter((b) => !b.earnedOn);
  const next = [...pending].sort(
    (a, b) => b.value / b.goal - a.value / a.goal,
  )[0];
  const groups = [all, earned, pending];
  const link =
    selected && ['fire', 'bolt'].includes(selected.code)
      ? 'goal'
      : selected && ['cup', 'star', 'leaf'].includes(selected.code)
        ? 'review'
        : 'practice';
  return (
    <div id="stats" className="awards33">
      <div className="overview33">
        <article className="summary33">
          <div
            className="circle33"
            style={{
              background:
                'conic-gradient(#009876 ' +
                (earned.length / all.length) * 100 +
                '%,#e4f4ee 0)',
            }}
          >
            <b>
              {earned.length}/{all.length}
            </b>
          </div>
          <div>
            <h2>Huy hiệu đã đạt</h2>
            <small>Chuỗi hiện tại · {data.streak} ngày</small>
            <a href="/flashcards/goal">Xem mục tiêu hôm nay →</a>
          </div>
        </article>
        <article className="near33">
          {next ? (
            <>
              <Medal code={next.code} />
              <div>
                <small>Sắp đạt huy hiệu</small>
                <h2>{info[next.code].title}</h2>
                <small>
                  Còn {next.goal - next.value} {info[next.code].unit} để đạt mốc{' '}
                  {next.goal.toLocaleString('vi-VN')}.
                </small>
                <Progress badge={next} />
              </div>
            </>
          ) : (
            <>
              <Medal code="cup" />
              <h2>Bạn đã mở khóa tất cả huy hiệu!</h2>
            </>
          )}
        </article>
      </div>
      <div className="row bar33">
        <h2>Bộ sưu tập huy hiệu</h2>
        <div className="tab33">
          {['Tất cả', 'Đã đạt', 'Chưa đạt'].map((name, i) => (
            <button
              key={name}
              className={tab === i ? 'active' : ''}
              aria-pressed={tab === i}
              onClick={() => setTab(i)}
            >
              {name} ({groups[i].length})
            </button>
          ))}
        </div>
      </div>
      {!groups[tab].length && (
        <p>
          {tab === 1
            ? 'Hoàn thành lượt ôn đầu tiên để nhận huy hiệu Khởi đầu.'
            : 'Bạn đã đạt tất cả huy hiệu.'}
        </p>
      )}
      <div className="grid">
        {groups[tab].map((b) => (
          <button
            key={b.code}
            className={'badge33' + (b.earnedOn ? '' : ' locked33')}
            onClick={() => {
              select(b);
              dialog.current?.showModal();
            }}
          >
            <Medal code={b.code} />
            {!b.earnedOn && (
              <svg
                className="lock33"
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <rect x="5" y="10" width="14" height="11" rx="3" />
                <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
              </svg>
            )}
            <b>{info[b.code].title}</b>
            <small>{info[b.code].subtitle}</small>
            <span className="bottom33">
              <Progress badge={b} />
            </span>
          </button>
        ))}
      </div>
      <div className="row foot33">
        <small>Bấm vào huy hiệu để xem điều kiện đạt.</small>
        <a href="/flashcards/leaderboard">Bảng xếp hạng XP →</a>
        <a href="/flashcards/stats">Thống kê Flashcard →</a>
      </div>
      <dialog id="detail33" ref={dialog} aria-labelledby="title33">
        <button
          className="close33"
          aria-label="Đóng"
          onClick={() => dialog.current?.close()}
        >
          ×
        </button>
        {selected && (
          <>
            <Medal code={selected.code} />
            <h2 id="title33">{info[selected.code].title}</h2>
            <p>{info[selected.code].description}</p>
            <Progress badge={selected} />
            {selected.earnedOn ? (
              <p>Đạt ngày {selected.earnedOn.split('-').reverse().join('/')}</p>
            ) : (
              <>
                <br />
                <a className="go" href={'/flashcards/' + link}>
                  {link === 'goal'
                    ? 'Xem mục tiêu'
                    : link === 'review'
                      ? 'Ôn tập ngay'
                      : 'Luyện tập ngay'}{' '}
                  →
                </a>
              </>
            )}
          </>
        )}
      </dialog>
    </div>
  );
}
