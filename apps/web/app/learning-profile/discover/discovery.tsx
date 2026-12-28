import { useState, useEffect, useRef } from 'react';
import { request } from '../../student/client';
import { FollowButton } from '../follows';
import MatchingPreferences from './matching-preferences';
import './discovery.css';
const paths = {
  bell: 'M5 17h14l-1-4V9a6 6 0 0 0-12 0v4zM10 20q2 3 4 0M12 2v1',
  down: 'M6 9l6 6 6-6',
  right: 'M9 6l6 6-6 6',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
  level: 'M5 20v-4M12 20V10M19 20V4',
  crown: 'M2 5l6 5 4-8 4 8 6-5-2 12H4zM5 21h14',
  user: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a8 6 0 0 1 16 0v2',
  plus: 'M15 21v-2a6 6 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M19 8v6m-3-3h6',
  sort: 'M7 20V4L3 8M7 4l4 4M17 4v16l-4-4m4 4 4-4',
  check: 'M4 12l5 5L20 6',
  x: 'M6 6l12 12M18 6L6 18',
  xp: 'M14 2 4 14h7l-1 8 10-12h-7z',
  fire: 'M12 2q8 6 5 10l3-2q4 12-8 12Q1 21 5 9l3 3q6-5 4-10z',
  medal:
    'M19 9a7 7 0 1 1-14 0 7 7 0 1 1 14 0M7 14l-1 8 6-3 6 3-1-8M9 9l2 2 4-4',
  reset: 'M3 4v6h6M3 10a9 9 0 1 1 1 7',
  users:
    'M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21v-1a8 6 0 0 1 16 0v1M17 4q6 3 0 7M19 15q4 2 3 6',
};
const titles = [
    'Tân binh',
    'Khám phá',
    'Chinh phục',
    'Tinh anh',
    'Cao thủ',
    'Huyền thoại',
  ],
  colors = [
    ['#d9f5e9', '#00684b'],
    ['#e3efff', '#225eae'],
    ['#eee7ff', '#6941b0'],
    ['#ffe6ef', '#a73461'],
    ['#ffecd9', '#9a430c'],
    ['#fff1c3', '#805300'],
  ];
const options = [
  ['Cấp độ', 'Cấp 1–4', 'Cấp 5–9', 'Cấp 10–14', 'Cấp 15+'],
  ['Danh hiệu', ...titles],
  ['Theo dõi', 'Chưa theo dõi', 'Đang theo dõi'],
  ['Đề xuất', 'XP cao nhất', 'Chuỗi dài nhất', 'Tên A–Z', 'Tên Z–A'],
];
function icon(k: keyof typeof paths, w = 17, c = 'currentColor') {
  return (
    <svg
      width={w}
      height={w}
      viewBox="0 0 24 24"
      aria-hidden
      fill="none"
      stroke={c}
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[k]} />
    </svg>
  );
}
const reasons = {
  goal: 'Cùng mục tiêu',
  course: 'Cùng khóa học',
  level: 'Cùng trình độ',
};
type Person = {
  matches: (keyof typeof reasons)[];
  id: string;
  name: string;
  following: boolean;
  avatar: string | null;
  tier: number | null;
  level: number | null;
  xp: number | null;
  days: number | null;
  badges: string[] | null;
};
type Result = {
  items: Person[];
  following: number;
  total: number;
  page: number;
  pages: number;
};
const awards: Record<string, string> = {
  leaf: 'Khởi đầu',
  fire: 'Bền bỉ 7 ngày',
  book: 'Vốn từ vững vàng',
  cup: 'Chuyên gia ôn tập',
  star: 'Chăm chỉ',
  target: 'Nhắm trúng đích',
  bolt: 'Kỷ luật 30 ngày',
  gem: 'Chinh phục 500 từ',
};
export default function Discovery() {
  const [q, search] = useState(''),
    [filters, set] = useState([0, 0, 0, 0]),
    [menu, open] = useState(-1),
    [page, go] = useState(1),
    [data, show] = useState<Result>(),
    [error, warn] = useState(''),
    [version, reload] = useState(0),
    [selected, select] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const current = data?.items.find((p) => p.id === selected);
  useEffect(() => {
    function close(e: Event) {
      if (!(e.target instanceof Element && e.target.closest('.menu'))) open(-1);
    }
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);
  useEffect(() => {
    let live = true;
    const [level, tier, follow, sort] = filters;
    const timer = setTimeout(() => {
      request<Result>(
        'me/follows/discover?q=' +
          encodeURIComponent(q) +
          '&level=' +
          level +
          '&tier=' +
          tier +
          '&follow=' +
          follow +
          '&sort=' +
          sort +
          '&page=' +
          page,
      )
        .then((r) => {
          if (live) {
            show(r);
            go(r.page);
            warn('');
          }
        })
        .catch((e) => {
          if (live) warn(e.message);
        });
    }, 220);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [filters, page, q, version]);
  useEffect(() => {
    if (current) dialog.current?.showModal();
    else dialog.current?.close();
  }, [current]);
  function reset(f = 0) {
    search('');
    set([0, 0, f, 0]);
    go(1);
    open(-1);
  }
  function dropdown(i: number) {
    const n = filters[i];
    return (
      <div className="menu" key={i}>
        <button
          aria-expanded={menu === i}
          className={n ? 'active' : ''}
          onClick={() => open(menu === i ? -1 : i)}
        >
          {icon((['level', 'crown', 'user', 'sort'] as const)[i])}
          {options[i][n]}
          {icon('down', 15)}
        </button>
        {menu === i && (
          <div className="popup">
            {options[i].map((s, j) => (
              <button
                key={s}
                className={n === j ? 'chosen' : ''}
                onClick={() => {
                  set(filters.map((v, k) => (i === k ? j : v)));
                  go(1);
                  open(-1);
                }}
              >
                {!j && i < 3 ? 'Tất cả' : s}
                {j === n && icon('check')}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }
  function card(p: Person, full = false) {
    const [bg, fg] = colors[(p.tier || 1) - 1];
    function view() {
      select(p.id);
    }
    return (
      <>
        <div
          className="person"
          style={{ '--bg': bg, '--fg': fg } as React.CSSProperties}
        >
          {p.avatar ? (
            <img
              className="photo"
              src={p.avatar}
              alt=""
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="photo">
              {p.name
                .trim()
                .split(/\s+/)
                .slice(-2)
                .map((s) => s[0])
                .join('')
                .toUpperCase()}
            </div>
          )}
          <div>
            {full ? (
              <h3>{p.name}</h3>
            ) : (
              <button className="name" onClick={view}>
                {p.name}
              </button>
            )}
            <div className="pill">
              {p.tier ? (
                <>
                  {icon('crown', 14)}
                  {titles[p.tier - 1]} · Cấp {p.level}
                </>
              ) : (
                'Học viên LingoStep'
              )}
            </div>
          </div>
        </div>
        {!!p.matches.length && (
          <div className="reasons48">
            {p.matches.map((key) => (
              <span key={key}>
                {icon(
                  key === 'goal' ? 'xp' : key === 'course' ? 'users' : 'level',
                  15,
                )}
                {reasons[key]}
              </span>
            ))}
          </div>
        )}
        <div className="metrics">
          <div>
            <div className="metric">
              {icon('xp', 17, '#008468')}
              {p.xp?.toLocaleString('vi-VN') ?? '—'}
            </div>
            <small>XP tích lũy</small>
          </div>
          <div>
            <div className="metric">
              {icon('fire', 17, '#ef7219')}
              {p.days === null ? '—' : p.days + ' ngày'}
            </div>
            <small>Chuỗi học</small>
          </div>
          <div>
            <div className="metric">
              {icon('medal', 17, '#8051cd')}
              {p.badges?.length ?? '—'}
            </div>
            <small>Huy hiệu</small>
          </div>
        </div>
        {full && !!p.badges?.length && (
          <>
            <h3>Huy hiệu nổi bật</h3>
            {p.badges.slice(0, 4).map((b) => (
              <div className="award" key={b}>
                <i>{icon('medal', 20)}</i>
                {awards[b] || b}
              </div>
            ))}
            <br />
          </>
        )}
        {full && <a className="plain" style={{marginBottom:10}} href={"/messages?peer="+p.id}>Nhắn tin</a>}
        <div className="row actions">
          {full ? (
            <a className="plain" href={'/learning-profile/' + p.id}>
              Hồ sơ đầy đủ
            </a>
          ) : (
            <button className="plain" onClick={view}>
              {icon('user')}Xem hồ sơ
            </button>
          )}
          <FollowButton
            key={p.id}
            id={p.id}
            following={p.following}
            refresh={() => reload((v) => v + 1)}
          />
        </div>
      </>
    );
  }
  return (
    <div
      id="discover47"
      onKeyDown={(e) => {
        if (e.key === 'Escape') open(-1);
      }}
    >
      <div className="crumb">
        <a href="/learning-profile">Hồ sơ học tập</a>
        {icon('right')}
        <b>Khám phá học viên</b>
      </div>
      <section className="hero">
        <h1>
          Khám phá <span>học viên</span>
        </h1>
        <p>Tìm bạn học, theo dõi tiến bộ và cùng nhau luyện tiếng Anh.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            go(1);
            reload((v) => v + 1);
          }}
        >
          {icon('search')}
          <input
            value={q}
            maxLength={100}
            onChange={(e) => {
              search(e.target.value);
              go(1);
            }}
            type="search"
            autoComplete="off"
            placeholder="Tìm theo tên học viên"
            aria-label="Tên học viên"
          />
          <button className="btn">Tìm kiếm</button>
        </form>
      </section>
      <MatchingPreferences
        saved={() => {
          reset();
          reload((n) => n + 1);
        }}
      />
      <div className="bar">
        <div className="group">
          {[0, 1, 2].map(dropdown)}
          <button className="reset" onClick={() => reset()}>
            {icon('reset')} Đặt lại
          </button>
        </div>
        {dropdown(3)}
      </div>
      <div className="head">
        <h2 aria-live="polite">
          {q || filters.some(Boolean) ? 'Kết quả' : 'Học viên gợi ý'}{' '}
          <span>· {data?.total ?? '…'}</span>
        </h2>
        <button onClick={() => reset(filters[2] === 2 ? 0 : 2)}>
          {icon('users')} Đang theo dõi ({data?.following ?? '…'})
        </button>
      </div>
      {error ? (
        <p role="alert">
          {error} <button onClick={() => reload((v) => v + 1)}>Thử lại</button>
        </p>
      ) : !data ? (
        <p>Đang tải…</p>
      ) : (
        <>
          <div className="grid">
            {data.items.map((p) => (
              <article key={p.id}>{card(p)}</article>
            ))}
            {!data.total && (
              <article className="empty">
                Không tìm thấy học viên công khai phù hợp.
                <button className="btn" onClick={() => reset()}>
                  Đặt lại
                </button>
              </article>
            )}
          </div>
          {data.pages > 1 && (
            <div className="pager">
              <button
                className="plain"
                disabled={page <= 1}
                onClick={() => go(page - 1)}
              >
                Trước
              </button>
              {page} / {data.pages}
              <button
                className="plain"
                disabled={page >= data.pages}
                onClick={() => go(page + 1)}
              >
                Sau
              </button>
            </div>
          )}
        </>
      )}
      <dialog
        ref={dialog}
        aria-label="Hồ sơ học viên"
        onClose={() => select('')}
      >
        <div className="row">
          <h2>Hồ sơ học viên</h2>
          <button
            className="close"
            aria-label="Đóng"
            onClick={() => dialog.current?.close()}
          >
            {icon('x')}
          </button>
        </div>
        {current && card(current, true)}
      </dialog>
    </div>
  );
}
