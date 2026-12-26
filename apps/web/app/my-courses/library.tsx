'use client';
import { useEffect, useRef, useState } from 'react';
import { Header } from '../home/header';
import { Footer } from '../home/footer';
import { Panel } from '../home/panel';
import { policies } from '../home/policies';
import { StudentDialog } from '../student/dialog';
import type { Account } from '../student/client';
import '../student/student.css';
import '../courses/courses.css';

import { loadAccount, request, type Lesson } from '../student/client';
import {
  Tile,
  Level,
  Mark,
  skills,
  filter,
  down,
  type Card,
} from '../courses/catalog';
import './my.css';

type Enrolled = Pick<
  Card,
  | 'id'
  | 'title'
  | 'slug'
  | 'level'
  | 'cover'
  | 'exam_type'
  | 'skills'
  | '_count'
> & {
  status: 'active' | 'completed';
  started: boolean;
  completed: number;
  progress_percent: number;
  resume_lesson: Lesson | null;
  has_final_test: boolean;
};
const tabs = ['Tất cả', 'Đang học', 'Chưa bắt đầu', 'Hoàn thành'];
const sorts = [
  'Gần đây nhất',
  'Tiến độ cao nhất',
  'Tiến độ thấp nhất',
  'Tên A → Z',
  'Tên Z → A',
];
function state(c: Enrolled) {
  return c.status === 'completed' ? 3 : c.started ? 1 : 2;
}
function LearningCard({ course: c }: { course: Enrolled }) {
  const done = state(c) === 3,
    fresh = state(c) === 2,
    next = c.resume_lesson,
    total = c._count.lessions;
  const label = !total
    ? 'Xem chi tiết'
    : done
      ? 'Ôn tập'
      : fresh
        ? 'Bắt đầu học'
        : 'Tiếp tục học';
  const hint = !total
    ? 'Chưa có bài học'
    : done
      ? 'Đã hoàn thành khóa học'
      : next
        ? 'Bài ' + next.position + ' · ' + next.title
        : c.has_final_test
          ? 'Còn bài thi cuối khóa'
          : 'Xem lại bài học';
  const href = !total
    ? '/courses/' + encodeURIComponent(c.slug)
    : '/learn/' + c.id + (next && !done ? '?lesson=' + next.id : '');
  return (
    <Tile
      card={{ ...c, price: null }}
      badge={
        done ? (
          <span className="state17">✓ Hoàn thành</span>
        ) : fresh ? (
          <span className="state17 new17">Chưa bắt đầu</span>
        ) : null
      }
    >
      <div className="row17">
        <span>
          {c.completed}/{total} bài đã học
        </span>
        <b>{c.progress_percent}%</b>
      </div>
      <div className="track17" title="Tiến độ tính theo bài bắt buộc nếu có">
        <div style={{ width: c.progress_percent + '%' }} />
      </div>
      <div className="lesson17">
        <Mark d={done ? 'M4 12l5 5L20 6' : 'M7 4l12 8-12 8z'} />
        <span title={hint}>{hint}</span>
      </div>
      <a
        className={'go17 ' + (done ? 'done17' : fresh ? 'start17' : '')}
        href={href}
        aria-label={label + ' · ' + c.title}
      >
        {done ? '↻ ' : ''}
        {label}
        {!done ? ' →' : ''}
      </a>
    </Tile>
  );
}
export default function MyCourses() {
  const [cards, setCards] = useState<Enrolled[]>([]),
    [error, warn] = useState(''),
    [loading, wait] = useState(true);
  const [user, setUser] = useState<Account | null>(null),
    [panel, setPanel] = useState(''),
    [search, query] = useState(''),
    [type, choose] = useState(0),
    [order, sort] = useState(0),
    [page, go] = useState(1),
    [expanded, toggle] = useState(false),
    [checks, setChecks] = useState<string[]>([]);
  const details = useRef<HTMLDetailsElement>(null),
    elapsed = useRef(0);
  useEffect(() => {
    let live = true;
    async function load() {
      const account = await loadAccount();
      if (!live) return;
      if (!account) {
        location.replace('/login');
        return;
      }
      setUser(account);
      if (!account.roles.includes('student'))
        throw Error('Trang này dành cho học viên.');
      const data = await request<Enrolled[]>('me/dashboard/courses');
      if (live) setCards(data);
    }
    load()
      .catch((e) => {
        if (live) warn(e.message);
      })
      .finally(() => {
        if (live) wait(false);
      });
    function close(e: Event) {
      if (details.current && !details.current.contains(e.target as Node))
        details.current.open = false;
    }
    document.addEventListener('click', close);
    return () => {
      live = false;
      document.removeEventListener('click', close);
    };
  }, []);
  const student = !!user?.roles.includes('student');
  function open(n: string) {
    if (['login', 'register', 'settings'].includes(n)) location.assign('/' + n);
    else setPanel(n);
  }

  const types = [...new Set(cards.map((c) => c.exam_type.name))];
  const groups = [
    ['Loại khóa học', ...types],
    ['Trình độ', 'Cơ bản', 'Trung bình', 'Nâng cao'],
    ['Kỹ năng', 'Nghe', 'Đọc', 'Viết', 'Từ vựng', 'Ngữ pháp', 'Nói'],
  ];
  const filtered = cards.filter((c) => {
    if (type && state(c) !== type) return false;
    if (!c.title.toLowerCase().includes(search.trim().toLowerCase()))
      return false;
    const values = [
      [types.indexOf(c.exam_type.name) + 1],
      [c.level],
      c.skills.map((s) => skills.indexOf(s) + 1),
    ];
    return values.every(
      (nums, i) =>
        !checks.some((k) => k.startsWith(i + ':')) ||
        nums.some((v) => checks.includes(i + ':' + v)),
    );
  });
  if (order > 2)
    filtered.sort(
      (a, b) => a.title.localeCompare(b.title, 'vi') * (order === 3 ? 1 : -1),
    );
  else if (order)
    filtered.sort(
      (a, b) =>
        (a.progress_percent - b.progress_percent) * (order === 1 ? -1 : 1),
    );
  const pages = Math.ceil(filtered.length / 6);
  return (
    <div id={student ? 'student' : undefined}>
      <Header open={open} user={user} catalog />
      <main className="wrap mine17" id="catalog">
        <a href="/">Trang chủ</a>　›　Khóa học của tôi
        <div className="hero6">
          <h1>
            Khóa học <em>của tôi</em>
          </h1>
          Theo dõi tiến độ và tiếp tục từ bài học gần nhất.
          <form
            className="find6"
            onSubmit={(e) => {
              e.preventDefault();
              go(1);
            }}
          >
            <Mark d="M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6" />
            <input
              type="search"
              placeholder="Tìm tên khóa học..."
              aria-label="Tên khóa học"
              value={search}
              onChange={(e) => {
                query(e.target.value);
                go(1);
              }}
            />
            <button className="green6">Tìm kiếm</button>
          </form>
        </div>
        <div className="bar6">
          <div className="tabs6" id="types6">
            {tabs.map((label, v) => (
              <button
                key={v}
                className={type === v ? 'on6' : ''}
                aria-pressed={type === v}
                onClick={() => {
                  choose(v);
                  go(1);
                }}
              >
                {label}
                <span>
                  {v
                    ? cards.filter((c) => state(c) === v).length
                    : cards.length}
                </span>
              </button>
            ))}
          </div>
          <div className="tabs6">
            <button
              id="open6"
              aria-expanded={expanded}
              onClick={() => toggle(!expanded)}
            >
              {filter} Bộ lọc
            </button>
            <details
              ref={details}
              onKeyDown={(e) => {
                if (e.key === 'Escape') e.currentTarget.open = false;
              }}
            >
              <summary>
                <Mark d="M3 6h11M3 12h8M3 18h5M18 5v14m-4-4 4 4 4-4" />
                {sorts[order]}
                {down}
              </summary>
              <div>
                {sorts.map((s, i) => (
                  <button
                    key={s}
                    onClick={() => {
                      sort(i);
                      go(1);
                      details.current!.open = false;
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </details>
          </div>
        </div>
        <div id="layout6">
          <aside id="filters6" className={expanded ? 'show6' : ''}>
            <div className="filtertop">
              {filter} Bộ lọc
              <button
                id="clear6"
                onClick={() => {
                  choose(0);
                  setChecks([]);

                  query('');
                  go(1);
                  sort(0);
                }}
              >
                Đặt lại
              </button>
            </div>
            {groups.map(([name, ...opts], g) => (
              <details open key={name}>
                <summary>
                  {name}
                  {down}
                </summary>
                {opts.map((v, j) => {
                  const k = g + ':' + (j + 1);
                  return (
                    <label key={k}>
                      <input
                        type="checkbox"
                        checked={checks.includes(k)}
                        onChange={(e) => {
                          setChecks(
                            e.target.checked
                              ? [...checks, k]
                              : checks.filter((x) => x !== k),
                          );
                          go(1);
                        }}
                      />
                      {g === 1 ? <Level level={j + 1} /> : v}
                    </label>
                  );
                })}
              </details>
            ))}
          </aside>
          <div>
            <div className="heading17">
              <h2 id="count6" aria-live="polite">
                {loading
                  ? 'Đang tải khóa học…'
                  : error || filtered.length + ' khóa học'}
              </h2>
              <a href="/courses">Khám phá khóa học →</a>
            </div>
            {error && (
              <button className="green6" onClick={() => location.reload()}>
                Thử lại
              </button>
            )}
            <div id="list6">
              {!loading && !error && !filtered.length && (
                <div className="empty17">
                  {cards.length
                    ? 'Không có khóa học phù hợp.'
                    : 'Bạn chưa ghi danh khóa học nào.'}
                </div>
              )}
              {filtered.slice((page - 1) * 6, page * 6).map((c) => (
                <LearningCard key={c.id} course={c} />
              ))}
            </div>
            <div className="pages6">
              {pages > 1 &&
                Array.from({ length: pages }, (_, i) => i + 1)
                  .filter(
                    (i) => i === 1 || i === pages || Math.abs(page - i) <= 2,
                  )
                  .map((i) => (
                    <button
                      key={i}
                      className={page === i ? 'on6' : ''}
                      onClick={() => {
                        go(i);
                        document
                          .getElementById('count6')
                          ?.scrollIntoView({ block: 'center' });
                      }}
                    >
                      {i}
                    </button>
                  ))}
            </div>
          </div>
        </div>
      </main>
      <Footer student={student} open={open} />
      {panel &&
        (student && user && !Object.hasOwn(policies, panel) ? (
          <StudentDialog
            key={panel}
            name={panel}
            open={open}
            refresh={async () => {}}
            account={user}
            elapsed={elapsed}
          />
        ) : (
          <Panel name={panel} open={open} signedIn={!!user} />
        ))}
    </div>
  );
}

