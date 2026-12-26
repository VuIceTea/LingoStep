'use client';
import { useState, useEffect, useRef, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import { Header } from '../home/header';
import { Footer } from '../home/footer';
import { Panel } from '../home/panel';
import { policies } from '../home/policies';
import { StudentDialog } from '../student/dialog';
import { request, type Account } from '../student/client';
import { Practice } from '../learn/[courseId]/practice';
import { badge, icon } from './icons';
import '../student/student.css';
import '../courses/courses.css';
import './tests.css';

export type Exam = {
  id: string;
  title: string;
  exam_type: { code: string; name: string };
  duration_seconds: number;
  total_questions: number;
  skills: string[];
  attempts: number;
  sections: { id: string; title: string; skill: string }[];
};
type HistoryRow = {
  id: string;
  mode: string;
  status: string;
  deadline_at: string | null;
  started_at: string;
  testVersion: { test_id: string; title_snapshot: string };
};
type Mine = { saved: string[]; attempts: HistoryRow[] };
const groups = [
  ['Hình thức', 'Đề ngắn', 'Theo kỹ năng', 'Đề đầy đủ'],
  ['Kỹ năng', 'Listening', 'Reading', 'Writing', 'Speaking'],
  ['Thời lượng', 'Dưới 30 phút', '30 – 60 phút', 'Trên 60 phút'],
  ['Trạng thái', 'Chưa làm', 'Đang làm', 'Đã hoàn thành'],
];
const sorts = [
  'Mới nhất',
  'Nhiều lượt làm',
  'Thời gian ngắn nhất',
  'Tên A → Z',
  'Tên Z → A',
];
const skill = (v: string) =>
  v.slice(0, 1).toUpperCase() + v.slice(1).toLowerCase();
function kind(e: Exam) {
  if (/mini|đề ngắn/i.test(e.title)) return 0;
  if (/full test|đề đầy đủ/i.test(e.title)) return 2;
  return e.duration_seconds < 1800 ? 0 : e.skills.length === 1 ? 1 : 2;
}
const live = (a: HistoryRow) =>
  a.status === 'in_progress' &&
  (!a.deadline_at || Date.parse(a.deadline_at) > Date.now());
const state = (a?: HistoryRow) => (!a ? 0 : live(a) ? 1 : 2);
const title = (e: Exam) =>
  e.title.toLowerCase().startsWith(e.exam_type.code.toLowerCase() + ' ')
    ? e.title.slice(e.exam_type.code.length + 1)
    : e.title;
function Card({
  e,
  saved,
  mark,
  view,
  status,
  busy,
}: {
  e: Exam;
  saved: boolean;
  mark: () => void;
  view: () => void;
  status: number;
  busy: boolean;
}) {
  const k = kind(e),
    toeic = e.exam_type.code === 'TOEIC';
  const [tone, bg, light] =
    k === 2
      ? ['#b34b13', '#fff0df', '#ff9f46']
      : toeic
        ? ['#007d63', '#dff7ee', '#18ba93']
        : ['#6152b6', '#efecff', '#9984f6'];
  const symbols: Record<string, Parameters<typeof badge>[0]> = {
    listening: 'listen',
    reading: 'read',
    writing: 'write',
    speaking: 'speak',
  };
  const sym = symbols[e.skills[0]?.toLowerCase()];
  return (
    <article
      className="exam9"
      style={{ '--tone': tone, '--bg': bg, '--light': light } as CSSProperties}
    >
      <div className="line9">
        <strong className="flex9">
          <span className="ico9">
            {badge(k === 2 ? 'full' : sym || 'full')}
          </span>
          {e.exam_type.code}
        </strong>
        <button
          className="mark9"
          aria-label={(saved ? 'Bỏ lưu ' : 'Lưu ') + title(e)}
          aria-pressed={saved}
          disabled={busy}
          onClick={mark}
        >
          {icon('mark')}
        </button>
      </div>
      <h3>
        <a href={'/tests/' + e.id}>{title(e)}</a>
      </h3>
      <div className="data9">
        <span className="flex9">
          {icon('clock')}
          {Math.ceil(e.duration_seconds / 60)} phút
        </span>
        <span className="flex9">
          {icon('list')}
          {e.total_questions} câu
        </span>
      </div>
      <div className="tags9">
        <span>{groups[0][k + 1]}</span>
        {e.skills.map((s) => (
          <span key={s}>{skill(s)}</span>
        ))}
      </div>
      <div className="line9 foot9">
        <span className="flex9">
          {icon('users')}
          {e.attempts.toLocaleString('vi-VN')} lượt
        </span>
        <button className="green6" onClick={view}>
          {['Xem đề →', 'Tiếp tục →', 'Xem điểm'][status]}
        </button>
      </div>
    </article>
  );
}
type View = {
  exam?: Exam;
  attempt?: HistoryRow;
  history?: boolean;
  login?: boolean;
};
export default function Library({ rows }: { rows: Exam[] | null }) {
  const [user, setUser] = useState<Account | null>(null),
    [panel, setPanel] = useState(''),
    [search, query] = useState(''),
    [tab, choose] = useState(''),
    [order, sort] = useState(0),
    [page, go] = useState(1),
    [expanded, toggle] = useState(false),
    [checks, check] = useState<string[]>([]),
    [mine, setMine] = useState<Mine>({ saved: [], attempts: [] }),
    [loading, load] = useState(true),
    [busy, wait] = useState(false),
    [error, warn] = useState(''),
    [view, setView] = useState<View>(),
    [running, run] = useState(false),
    [score, result] = useState('');
  const menu = useRef<HTMLDetailsElement>(null),
    dialog = useRef<HTMLDialogElement>(null),
    elapsed = useRef(0),
    router = useRouter();
  const student = !!user?.roles.includes('student');
  async function refresh() {
    try {
      setMine(await request<Mine>('tests/library/mine'));
    } catch {
      warn('Chưa tải được lịch sử làm bài và đề đã lưu.');
    }
  }
  useEffect(() => {
    fetch('/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const u = await r.json();
        setUser(u);
        if (u?.roles.includes('student')) await refresh();
      })
      .catch(() => warn('Không kiểm tra được phiên đăng nhập.'))
      .finally(() => load(false));
    function close(e: Event) {
      if (menu.current && !menu.current.contains(e.target as Node))
        menu.current.open = false;
    }
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);
  useEffect(() => {
    const a = view?.attempt;
    if (!a || live(a)) return;
    let current = true;
    async function read(a: HistoryRow) {
      const path = 'test-attempts/' + a.id;
      if (a.status === 'in_progress')
        await request(path + '/expire', 'POST', {});
      const data = await request<{
        overall_score: number | null;
        scaled_score: number | null;
      }>(path + '/result');
      const value = data.scaled_score ?? data.overall_score;
      if (current)
        result(
          value === null ? 'Đang chấm điểm' : 'Kết quả: ' + value + ' điểm',
        );
    }
    read(a).catch(() => {
      if (current) result('Chưa tải được kết quả.');
    });
    return () => {
      current = false;
    };
  }, [view]);
  function open(n: string) {
    if (['login', 'register', 'settings'].includes(n)) location.assign('/' + n);
    else setPanel(n);
  }
  function show(v: View) {
    setView(v);
    result('');
    if (!dialog.current?.open) dialog.current?.showModal();
  }
  function privateView(v: View) {
    show(student ? v : { login: true });
  }
  async function mark(e: Exam) {
    if (!student) return show({ login: true });
    const saved = !mine.saved.includes(e.id);
    wait(true);
    warn('');
    try {
      await request('tests/' + e.id + '/bookmark', 'PUT', { saved });
      setMine((prev) => ({
        ...prev,
        saved: saved
          ? [...prev.saved, e.id]
          : prev.saved.filter((x) => x !== e.id),
      }));
    } catch {
      warn('Chưa cập nhật được đề đã lưu. Vui lòng thử lại.');
    } finally {
      wait(false);
    }
  }
  const types = [...new Set(rows?.map((e) => e.exam_type.code))];
  const latest = new Map<string, HistoryRow>();
  for (const a of mine.attempts) {
    const id = a.testVersion.test_id;
    if (!latest.has(id) || (live(a) && !live(latest.get(id)!)))
      latest.set(id, a);
  }
  const filtered = (rows || []).filter((e) => {
    if (
      tab === 'saved'
        ? !mine.saved.includes(e.id)
        : tab && tab !== e.exam_type.code
    )
      return false;
    if (
      !(e.exam_type.code + ' ' + e.title)
        .toLowerCase()
        .includes(search.trim().toLowerCase())
    )
      return false;
    return [
      [kind(e)],
      e.skills.map((x) => groups[1].indexOf(skill(x)) - 1),
      [e.duration_seconds < 1800 ? 0 : e.duration_seconds <= 3600 ? 1 : 2],
      [state(latest.get(e.id))],
    ].every(
      (vals, g) =>
        !checks.some((x) => x.startsWith(g + ':')) ||
        vals.some((v) => checks.includes(g + ':' + v)),
    );
  });
  if (order)
    filtered.sort((a, b) =>
      order === 1
        ? b.attempts - a.attempts
        : order === 2
          ? a.duration_seconds - b.duration_seconds
          : (a.exam_type.code + a.title).localeCompare(
              b.exam_type.code + b.title,
              'vi',
            ) * (order === 3 ? 1 : -1),
    );
  const pages = Math.ceil(filtered.length / 6),
    current = Math.min(page, pages || 1);
  const exam = view?.exam,
    attempt = view?.attempt;
  const filter = (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="2"
      fill="none"
    >
      <path d="M3 7h4m6 0h8M3 17h8m6 0h4M13 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M17 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0" />
    </svg>
  );
  return (
    <div id={student ? 'student' : undefined}>
      <Header user={user} open={open} exams />
      <main className="wrap tests9" id="catalog">
        <a href="/">Trang chủ</a>　›　Thư viện đề thi
        <div className="hero6">
          <h1>
            Thư viện <em>đề thi</em>
          </h1>
          Luyện từng kỹ năng hoặc thử sức với một đề thi đầy đủ.
          <form
            className="find6"
            onSubmit={(e) => {
              e.preventDefault();
              go(1);
            }}
          >
            <svg
              width="21"
              height="21"
              fill="none"
              stroke="#577773"
              strokeWidth="2"
            >
              <circle cx="9" cy="9" r="7" />
              <path d="M14 14l6 6" />
            </svg>
            <input
              type="search"
              placeholder="Tìm tên đề thi..."
              aria-label="Tên đề thi"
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
            {['', ...types, 'saved'].map((t) => (
              <button
                key={t}
                className={tab === t ? 'on6' : ''}
                aria-pressed={tab === t}
                disabled={t === 'saved' && loading}
                onClick={() => {
                  if (t === 'saved' && !student) return show({ login: true });
                  choose(t);
                  go(1);
                }}
              >
                {t === 'saved' ? <>{icon('mark')} Đã lưu</> : t || 'Tất cả'}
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
              ref={menu}
              onKeyDown={(e) => {
                if (e.key === 'Escape') e.currentTarget.open = false;
              }}
            >
              <summary>
                {icon('list')}
                {sorts[order]}
                {icon('down')}
              </summary>
              <div>
                {sorts.map((s, i) => (
                  <button
                    key={s}
                    onClick={() => {
                      sort(i);
                      go(1);
                      menu.current!.open = false;
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </details>
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        <div id="layout6">
          <aside id="filters6" className={expanded ? 'show6' : ''}>
            <div className="filtertop">
              {filter} Bộ lọc
              <button
                id="clear6"
                onClick={() => {
                  choose('');
                  check([]);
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
                  {icon('down')}
                </summary>
                {opts.map((v, j) => {
                  const k = g + ':' + j;
                  return (
                    <label key={k}>
                      <input
                        type="checkbox"
                        checked={checks.includes(k)}
                        onChange={(e) => {
                          if (g === 3 && !student) return show({ login: true });
                          check(
                            e.target.checked
                              ? [...checks, k]
                              : checks.filter((x) => x !== k),
                          );
                          go(1);
                        }}
                      />
                      {v}
                    </label>
                  );
                })}
              </details>
            ))}
          </aside>
          <div>
            <div className="count9">
              <h2 id="count6" aria-live="polite">
                {!rows
                  ? 'Không tải được đề thi'
                  : !rows.length
                    ? 'Chưa có đề thi được xuất bản'
                    : filtered.length
                      ? filtered.length + ' đề thi'
                      : 'Không tìm thấy đề phù hợp'}
              </h2>
              <button
                id="history9"
                className="flex9"
                disabled={loading}
                onClick={() =>
                  student
                    ? location.assign('/attempts/history')
                    : privateView({ history: true })
                }
              >
                {icon('history')} Lịch sử làm bài
              </button>
            </div>
            {!rows && (
              <button className="green6" onClick={() => location.reload()}>
                Thử lại
              </button>
            )}
            <div id="list6">
              {filtered.slice((current - 1) * 6, current * 6).map((e) => (
                <Card
                  key={e.id}
                  e={e}
                  status={state(latest.get(e.id))}
                  saved={mine.saved.includes(e.id)}
                  busy={loading || busy}
                  mark={() => mark(e)}
                  view={() =>
                    latest.has(e.id)
                      ? show({ exam: e, attempt: latest.get(e.id) })
                      : location.assign('/tests/' + e.id)
                  }
                />
              ))}
            </div>
            <div className="pages6">
              {pages > 1 &&
                Array.from({ length: pages }, (_, i) => i + 1)
                  .filter(
                    (i) => i === 1 || i === pages || Math.abs(current - i) <= 2,
                  )
                  .map((i) => (
                    <button
                      key={i}
                      className={current === i ? 'on6' : ''}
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
        <dialog
          ref={dialog}
          id="info6"
          className={running ? 'wide9' : ''}
          onClose={() => {
            setView(undefined);
            run(false);
            if (student) void refresh();
            router.refresh();
          }}
        >
          {view?.login ? (
            <>
              <h2>{user ? 'Dành cho học viên' : 'Đăng nhập để tiếp tục'}</h2>
              {!user && (
                <button className="item9" onClick={() => open('login')}>
                  Đăng nhập →
                </button>
              )}
            </>
          ) : view?.history ? (
            <>
              <h2>Lịch sử làm bài</h2>
              {!mine.attempts.length && <p>Bạn chưa làm đề thi nào.</p>}
              {mine.attempts.map((a) => (
                <button
                  className="item9"
                  key={a.id}
                  onClick={() =>
                    show({
                      attempt: a,
                      exam: rows?.find((e) => e.id === a.testVersion.test_id),
                    })
                  }
                >
                  {a.testVersion.title_snapshot}
                  <br />
                  <small>
                    {new Date(a.started_at).toLocaleString('vi-VN')} ·{' '}
                    {a.mode === 'practice' ? 'Luyện tập' : 'Thi thử'} ·{' '}
                    {live(a) ? 'Tiếp tục' : 'Xem điểm'}
                  </small>
                </button>
              ))}
            </>
          ) : (
            view && (
              <>
                <h2>{attempt?.testVersion.title_snapshot || exam?.title}</h2>
                {exam && !running && !attempt && (
                  <>
                    <p>
                      {exam.exam_type.code} ·{' '}
                      {Math.ceil(exam.duration_seconds / 60)} phút ·{' '}
                      {exam.total_questions} câu
                    </p>
                    {exam.sections.map((s) => (
                      <p key={s.id}>
                        {s.title} · {skill(s.skill)}
                      </p>
                    ))}
                  </>
                )}
                {!student ? (
                  <button className="item9" onClick={() => privateView({})}>
                    Đăng nhập để làm bài →
                  </button>
                ) : attempt && !live(attempt) ? (
                  <>
                    <p>{score || 'Đang tải kết quả…'}</p>
                    <a
                      className="item9"
                      href={`/attempts/${attempt.id}/result`}
                    >
                      Xem kết quả chi tiết →
                    </a>
                    {exam && (
                      <button className="item9" onClick={() => show({ exam })}>
                        Làm lại đề
                      </button>
                    )}
                  </>
                ) : (
                  <Practice
                    key={attempt?.id || exam?.id}
                    library={{
                      id: exam?.id || attempt!.testVersion.test_id,
                      resume: attempt?.id,
                      finished: () => {
                        void refresh();
                      },
                    }}
                    active={run}
                  />
                )}
              </>
            )
          )}
          <button className="green6" onClick={() => dialog.current?.close()}>
            {running ? 'Đóng và làm tiếp sau' : 'Đóng'}
          </button>
        </dialog>
      </main>
      <Footer student={student} open={open} />
      {panel &&
        (student && user && !Object.hasOwn(policies, panel) ? (
          <StudentDialog
            key={panel}
            name={panel}
            open={open}
            refresh={refresh}
            account={user}
            elapsed={elapsed}
          />
        ) : (
          <Panel name={panel} open={open} signedIn={!!user} />
        ))}
    </div>
  );
}
