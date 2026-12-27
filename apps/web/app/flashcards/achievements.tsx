import { useState, useEffect, useId, useRef } from 'react';
import { request } from '../student/client';
import './achievements.css';
const palette = [
  ['#50dca9', '#008064'],
  ['#ffb84c', '#ec511e'],
  ['#ad91ff', '#663ed8'],
  ['#ffda65', '#db840e'],
  ['#6ccaff', '#246bcf'],
  ['#ff8da7', '#d83761'],
  ['#ffb455', '#e46616'],
  ['#66c5ee', '#2455c5'],
];
const marks = {
  leaf: 'M50 61Q21 39 69 27Q74 66 50 61Z M39 68L60 40',
  fire: 'M48 25Q68 38 63 46L69 40Q76 65 50 67Q28 65 34 40L41 48Q50 43 48 25Z',
  book: 'M50 39Q40 32 30 35V61Q41 58 50 64Q59 58 70 61V35Q60 32 50 39V64',
  cup: 'M37 31H63V42Q63 56 50 56Q37 56 37 42Z M37 35H29Q29 49 39 49 M63 35H71Q71 49 61 49 M50 56V65 M40 65H60',
  star: 'M50 26L57 40L73 42L61 53L64 69L50 61L36 69L39 53L27 42L43 40Z',
  target:
    'M50 28a20 20 0 1 0 20 20 M50 38a10 10 0 1 0 10 10 M50 48L70 28M64 28H70V34',
  bolt: 'M55 25L33 52H48L44 69L67 41H53Z',
  gem: 'M29 42L39 31H61L71 42L50 66Z M29 42H71 M40 42L50 66L60 42L50 31Z',
};
const info = {
  leaf: {
    index: 0,
    title: 'Khởi đầu',
    subtitle: 'Lượt ôn đầu tiên',
    unit: 'lượt',
    description: 'Hoàn thành lần ôn Flashcard đầu tiên.',
  },
  fire: {
    index: 1,
    title: 'Bền bỉ 7 ngày',
    subtitle: '7 ngày liên tiếp',
    unit: 'ngày',
    description: 'Đạt mục tiêu Flashcard mỗi ngày trong 7 ngày liên tiếp.',
  },
  book: {
    index: 2,
    title: 'Vốn từ vững vàng',
    subtitle: 'Ghi nhớ 100 từ',
    unit: 'từ',
    description:
      'Trả lời đúng ít nhất 70% sau tối thiểu 3 lượt luyện tập cho mỗi từ trong 100 từ khác nhau.',
  },
  cup: {
    index: 3,
    title: 'Chuyên gia ôn tập',
    subtitle: '1.000 lượt ôn',
    unit: 'lượt',
    description:
      'Hoàn thành tổng cộng 1.000 lượt đánh giá Flashcard khi ôn tập.',
  },
  star: {
    index: 4,
    title: 'Chăm chỉ',
    subtitle: '100 lượt ôn',
    unit: 'lượt',
    description: 'Hoàn thành 100 lượt ôn Flashcard.',
  },
  target: {
    index: 5,
    title: 'Nhắm trúng đích',
    subtitle: '10 câu đúng liên tiếp',
    unit: 'câu',
    description: 'Trả lời đúng 10 câu liên tiếp trong một phiên luyện tập.',
  },
  bolt: {
    index: 6,
    title: 'Kỷ luật 30 ngày',
    subtitle: '30 ngày liên tiếp',
    unit: 'ngày',
    description: 'Đạt mục tiêu hằng ngày trong 30 ngày liên tiếp.',
  },
  gem: {
    index: 7,
    title: 'Chinh phục 500 từ',
    subtitle: 'Ghi nhớ 500 từ',
    unit: 'từ',
    description:
      'Đạt độ chính xác từ 70% sau ít nhất 3 lượt luyện tập cho từng từ trong 500 từ khác nhau.',
  },
};
type Badge = {
  code: keyof typeof marks;
  value: number;
  goal: number;
  earnedOn: string | null;
};
type Result = { streak: number; badges: Badge[] };
function Medal({ code }: { code: Badge['code'] }) {
  const id = useId();
  const [a, b] = palette[info[code].index];
  return (
    <svg aria-hidden="true" className="medal33" viewBox="0 0 100 112">
      <defs>
        <linearGradient id={id} x2=".4" y2="1">
          <stop stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
      </defs>
      <path
        fill={b}
        d="M32 64L13 106L31 100L40 111L50 78L61 111L70 100L88 106L68 64Z"
      />
      <path
        fill={a}
        d="M30 67L19 100L31 95L37 101L45 72M55 72L63 101L70 95L81 100L68 67"
      />
      <circle cx="50" cy="47" r="44" fill={'url(#' + id + ')'} />
      <circle
        cx="50"
        cy="47"
        r="38"
        fill="none"
        stroke="white"
        strokeOpacity=".62"
        strokeWidth="3"
      />
      <path
        fill="none"
        d={marks[code]}
        stroke="white"
        strokeWidth="4"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}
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
    request<Result>('flashcards/achievements')
      .then((result) => {
        if (active) setData(result);
      })
      .catch((e) => {
        if (active) warn(e.message);
      });
    return () => {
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
