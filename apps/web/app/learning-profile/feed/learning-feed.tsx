import { Discussion, LinkedDiscussion } from './discussion';
import { useEffect, useRef, useState } from 'react';
import { request } from '../../student/client';
import { Icon } from '../../student/icons';
import { TitleBadge, type LearnerTitle } from '../../student/learner-title';
import { Medal, info, type Badge } from '../../flashcards/medal';
import './feed.css';

const filters = {
  all: 'Tất cả',
  milestone: 'Thành tích',
  badge: 'Huy hiệu',
  level: 'Lên cấp',
  course: 'Khóa học',
};
type Kind = keyof typeof filters;
type Person = {
  id: string;
  name: string;
  avatar: string | null;
  level?: number;
  title?: LearnerTitle;
};
type Story = {
  owner: string;
  key: string;
  label: string;
  day: string;
  kind: Exclude<Kind, 'all'>;
  active: boolean;
  cheers: number;
  comments: number;
};
type Feed = { people: Person[]; items: Story[]; more: boolean };
const palette = [
  ['#f0e7ff', '#683bab'],
  ['#ffe6ed', '#9e3359'],
  ['#e3efff', '#245992'],
  ['#ffebd6', '#944500'],
];
function Avatar({ person }: { person: Person }) {
  const [background, color] = palette[parseInt(person.id[0], 16) % 4];
  return person.avatar ? (
    <img
      className="avatar44"
      src={person.avatar}
      alt=""
      referrerPolicy="no-referrer"
    />
  ) : (
    <span className="avatar44" style={{ background, color }}>
      {person.name
        .trim()
        .split(/\s+/)
        .slice(-2)
        .map((s) => s[0])
        .join('')
        .toUpperCase()}
    </span>
  );
}
function describe(item: Story) {
  const { key, label, kind } = item;
  if (kind === 'badge' && Object.hasOwn(info, label)) {
    const badge = info[label as Badge['code']];
    return [
      'đã mở khóa một huy hiệu mới.',
      'Huy hiệu mới',
      badge.title,
      badge.subtitle,
      '#ed7027',
    ];
  }
  if (kind === 'course')
    return [
      'đã hoàn thành một khóa học.',
      'Hoàn thành khóa học',
      label,
      'Đã hoàn thành chương trình học',
      '#008668',
    ];
  if (kind === 'level')
    return [
      'vừa lên cấp.',
      'Cấp độ mới',
      'Cấp ' + label,
      'Mốc ' +
        (50 * Number(label) * (Number(label) - 1)).toLocaleString('vi-VN') +
        ' XP',
      '#8654da',
    ];
  const unit = key.startsWith('cards:')
    ? ' thẻ đã ôn'
    : key.startsWith('tests:')
      ? ' lượt thi đã nộp'
      : ' XP';
  return [
    'đã đạt một cột mốc học tập.',
    'Thành tích mới',
    Number(label).toLocaleString('vi-VN') + unit,
    key.startsWith('tests:') ? 'Luyện thi' : 'Học cùng Flashcard',
    '#3185cf',
  ];
}

function Activity({ item, person }: { item: Story; person: Person }) {
  const [open, toggle] = useState(false);
  const [saving, busy] = useState(false);
  const [error, warn] = useState('');
  const [reaction, set] = useState({
    active: item.active,
    cheers: item.cheers,
  });
  useEffect(() => {
    set({ active: item.active, cheers: item.cheers });
  }, [item]);
  const [action, tag, title, detail, tone] = describe(item);
  async function cheer() {
    if (saving) return;
    busy(true);
    warn('');
    try {
      set(
        await request<{ active: boolean; cheers: number }>(
          'me/feed/cheer',
          'PUT',
          {
            owner: item.owner,
            key: item.key,
            active: !reaction.active,
          },
        ),
      );
      window.dispatchEvent(new Event('feed-changed'));
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Vui lòng thử lại.');
    } finally {
      busy(false);
    }
  }
  return (
    <article>
      <div className="user44">
        <Avatar person={person} />
        <div>
          <div className="person44">
            <a href={'/learning-profile/' + person.id}>{person.name}</a>
            {person.title && <TitleBadge title={person.title} />}
          </div>
          <small>{dateLabel(item.day)}</small>
        </div>
      </div>
      <p>
        {person.name.trim().split(/\s+/).at(-1)} {action}
      </p>
      <div className="art44" style={{ '--tone': tone } as React.CSSProperties}>
        <div className="seal44">
          {item.kind === 'badge' && Object.hasOwn(info, item.label) ? (
            <Medal code={item.label as Badge['code']} />
          ) : (
            <svg viewBox="0 0 84 96" aria-hidden="true">
              <path
                fill={tone}
                d="M21 62L9 92L33 83L39 96L42 69L51 96L60 86L75 92L63 62Z"
              />
              <circle cx="42" cy="40" r="39" fill={tone} />
              <circle
                cx="42"
                cy="40"
                r="34"
                fill="none"
                stroke="white"
                strokeOpacity=".65"
                strokeWidth="3"
              />
              <path
                fill="none"
                stroke="white"
                strokeWidth="3.5"
                strokeLinejoin="round"
                strokeLinecap="round"
                d={
                  item.kind === 'level'
                    ? 'M23 30L33 37L42 23L51 37L61 30L56 50H28ZM30 56H54'
                    : item.kind === 'course'
                      ? 'M20 34L42 23L64 34L42 45ZM29 39V49Q42 60 55 49V39M62 36V49'
                      : 'M28 23H56V36Q56 50 42 50Q28 50 28 36ZM28 27H21Q21 41 31 41M56 27H63Q63 41 53 41M42 50V59M33 59H51'
                }
              />
            </svg>
          )}
        </div>
        <div>
          <b>{tag}</b>
          <h3>{title}</h3>
          <small>{detail}</small>
        </div>
      </div>
      <div className="foot44">
        <button
          disabled={saving}
          aria-pressed={reaction.active}
          onClick={cheer}
        >
          <Icon name="party44" size={17} />
          {reaction.active ? 'Đã chúc mừng' : 'Chúc mừng'}
        </button>
        <button aria-expanded={open} onClick={() => toggle(!open)}>
          <Icon name="comment46" size={17} /> Bình luận ({item.comments})
        </button>
        <small aria-live="polite">{reaction.cheers} lời chúc mừng</small>
      </div>
      {open && <Discussion owner={item.owner} eventKey={item.key} />}
      {error && <p role="alert">{error}</p>}
    </article>
  );
}
function dateLabel(day: string) {
  const now = Date.now() + 7 * 3600000;
  const diff = Math.floor(now / 86400000) - Date.parse(day) / 86400000;
  return diff === 0
    ? 'Hôm nay'
    : diff === 1
      ? 'Hôm qua'
      : day.split('-').reverse().join('/');
}

export function LearningFeed() {
  const [kind, filter] = useState<Kind>('all');
  const [owner, pick] = useState('');
  const [page, go] = useState(1);
  const [data, load] = useState<Feed>();
  const [error, warn] = useState('');
  const [version, retry] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let timer: number | undefined;
    function refresh() {
      if (document.hidden || timer !== undefined) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        retry(v => v + 1);
      }, 350);
    }
    window.addEventListener('feed-changed', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('feed-changed', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  useEffect(() => {
    let live = true;
    warn('');
    request<Feed>(
      'me/feed?kind=' +
        kind +
        '&page=' +
        page +
        (owner ? '&owner=' + owner : ''),
    )
      .then((result) => {
        if (live) load(result);
      })
      .catch((e) => {
        if (live) warn(e.message);
      });
    return () => {
      live = false;
    };
  }, [kind, owner, page, version]);
  function change(k: Kind, id: string, n = 1) {
    filter(k);
    pick(id);
    go(n);
    load(undefined);
    retry((v) => v + 1);
    top.current?.scrollIntoView({ block: 'start' });
  }
  const people = new Map(data?.people.map((p) => [p.id, p]));
  return (
    <div id="ls44">
      <div className="flex44 crumb44">
        <a href="/learning-profile">Hồ sơ học tập</a>
        <Icon name="next" size={15} />
        <em>Bảng tin</em>
      </div>
      <div className="hero44">
        <h1>
          Bảng tin <em>học tập</em>
        </h1>
        <p>Cùng chúc mừng những bước tiến của bạn học.</p>
      </div>
      <LinkedDiscussion />
      <div className="layout44" ref={top}>
        <section>
          <div className="tags44">
            {(Object.keys(filters) as Kind[]).map((k) => (
              <button
                key={k}
                aria-pressed={kind === k}
                onClick={() => change(k, owner)}
              >
                {filters[k]}
              </button>
            ))}
          </div>
          {owner && (
            <div className="filter44">
              <b>{people.get(owner)?.name}</b>
              <button onClick={() => change(kind, '')}>Bỏ lọc ×</button>
            </div>
          )}
          {error ? (
            <div role="alert">
              {error}
              <button onClick={() => retry((v) => v + 1)}>Thử lại</button>
            </div>
          ) : !data ? (
            <p role="status">Đang tải bảng tin…</p>
          ) : !data.items.length ? (
            <article className="empty44">
              {!people.size ? (
                <>
                  <p>Chưa có hồ sơ công khai nào trong danh sách theo dõi.</p>
                  <a href="/flashcards/leaderboard">Khám phá bảng xếp hạng →</a>
                </>
              ) : kind !== 'all' || owner || page > 1 ? (
                <>
                  Chưa có hoạt động phù hợp.
                  <button onClick={() => change('all', '')}>
                    Xem tất cả hoạt động
                  </button>
                </>
              ) : (
                'Chưa có hoạt động được chia sẻ.'
              )}
            </article>
          ) : (
            data.items.map((item, i) => {
              const person = people.get(item.owner);
              return (
                person && (
                  <div key={item.owner + item.key}>
                    {data.items[i - 1]?.day !== item.day && (
                      <div className="date44">{dateLabel(item.day)}</div>
                    )}
                    <Activity item={item} person={person} />
                  </div>
                )
              );
            })
          )}
          {data && (data.more || page > 1) && (
            <div className="foot44">
              <button
                disabled={page === 1}
                onClick={() => change(kind, owner, page - 1)}
              >
                Trước
              </button>
              Trang {page}
              <button
                disabled={!data.more}
                onClick={() => change(kind, owner, page + 1)}
              >
                Sau
              </button>
            </div>
          )}
        </section>
        <aside>
          <div className="box44">
            <h2>
              Đang theo dõi <em>· {people.size}</em>
            </h2>
            <div className="peopleGrid44">
              {data?.people.map((p) => (
                <button
                  className="people44"
                  key={p.id}
                  aria-pressed={owner === p.id}
                  onClick={() => change('all', owner === p.id ? '' : p.id)}
                >
                  <Avatar person={p} />
                  <span>
                    {p.name}
                    <small>
                      {p.title
                        ? p.title.name + ' · Cấp ' + p.level
                        : 'Học viên'}
                    </small>
                  </span>
                  <Icon name="next" size={16} />
                </button>
              ))}
            </div>
            <button className="all44" onClick={() => change('all', '')}>
              Xem tất cả hoạt động
            </button>
          </div>
          <div className="note44">
            <Icon name="shield42" size={18} />
            Bạn chỉ thấy những hoạt động mà học viên cho phép chia sẻ.
          </div>
          <a href="/learning-profile#followers">Quản lý theo dõi →</a>
        </aside>
      </div>
    </div>
  );
}
