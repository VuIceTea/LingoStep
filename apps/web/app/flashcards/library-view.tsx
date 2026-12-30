'use client';
import { useState, useEffect, useRef, type CSSProperties } from 'react';

import { ReviewSession } from './review-session';
import { WeakWords } from './weak';
import { Practice } from './practice';
import { ReviewHistory } from './review-history';
import { Leaderboard } from './leaderboard';
import { Achievements } from './achievements';
import { Goal } from './goal';
import { Statistics } from './statistics';
import { Manager } from './manager';
import { Header } from '../home/header';
import { Footer } from '../home/footer';
import { Panel } from '../home/panel';
import { policies } from '../home/policies';
import { StudentDialog } from '../student/dialog';
import { request, type Account } from '../student/client';
import { badge, icon } from '../tests/icons';
import { Study, CardFields, type Card } from './study';
import '../student/student.css';
import '../courses/courses.css';
import '../tests/tests.css';
import './cards.css';

import { sets, type Library, type Deck, type Set14 } from './library';
const palette = [
  ['#14b590', '#00785e', '#dff7ed'],
  ['#a28aff', '#6850c8', '#eeeaff'],
  ['#ffac52', '#bf5315', '#fff0df'],
  ['#62bbff', '#2269bc', '#e5f4ff'],
  ['#78ce77', '#268451', '#e5f9e9'],
  ['#ff8eae', '#c7456a', '#ffedf3'],
];
const glyph = [
  'M3 7h18v14H3zM8 7V4h8v3M3 11q9 6 18 0M12 13v3',
  '',
  'M4 17Q1 15 2 9Q3 3 11 3Q21 3 22 11Q22 19 11 19L4 22ZM7 10h.3m4.5 0h.3m4.5 0h.3',
  'M2 13 10 10V5q2-6 4 0v5l8 3v3l-8-2v4l3 2v2l-5-1-5 1v-2l3-2v-4l-8 2Z',
  'M5 19Q0 5 21 3Q22 22 6 19M3 22l12-12',
  '',
];
const sorts = [
  'Mới nhất',
  'Nhiều thẻ nhất',
  'Đến hạn nhiều nhất',
  'Tên A → Z',
  'Tên Z → A',
];
const topics = ['Công việc', 'Học thuật', 'Đời sống', 'Du lịch', 'Khác'];
const groups = [
  ['Trạng thái', 'Chưa học', 'Đang học', 'Đã thuộc'],
  ['Chủ đề', ...topics],
  ['Số lượng thẻ', 'Dưới 50 thẻ', '50 – 100 thẻ', 'Trên 100 thẻ'],
];
export function FlashcardLibrary({ leaderboard = false, awards = false, goal = false, weak = false, practicing = false, history = false, statistics = false, managing = false, reviewing = false, reviewDeck }: { leaderboard?: boolean; awards?: boolean; goal?: boolean; weak?: boolean; practicing?: boolean; history?: boolean; statistics?: boolean; managing?: boolean; reviewing?: boolean; reviewDeck?: string }) {
  const [user, setUser] = useState<Account | null>(null),
    [panel, setPanel] = useState(''),
    [search, query] = useState(''),
    [tab, choose] = useState(''),
    [order, sort] = useState(0),
    [page, go] = useState(1),
    [expanded, toggle] = useState(false),
    [checks, check] = useState<string[]>([]),
    [loading, load] = useState(true),
    [error, warn] = useState(''),
    [busy, wait] = useState(false),
    [library, setLibrary] = useState<Library>(),
    [now, tick] = useState(0),
    [view, show] = useState<{
      deck?: Set14;
      card?: Card;
      study?: Card[];
      name?: string;
    }>(),
    [msg, notice] = useState('');
  const menu = useRef<HTMLDetailsElement>(null),
    dialog = useRef<HTMLDialogElement>(null),
    elapsed = useRef(0),
    offset = useRef(0);
  const student = !!user?.roles.includes('student');
  async function refresh() {
    const data = await request<Library>('flashcard-decks/library');
    offset.current = Date.parse(data.now) - Date.now();
    tick(Date.parse(data.now));
    setLibrary(data);
    warn('');
    return data;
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
        if (!leaderboard && !awards && !goal && !history && !statistics && u?.roles?.includes('student')) await refresh();
      })
      .catch(() => warn('Không kiểm tra được phiên đăng nhập.'))
      .finally(() => load(false));
    function close(e: Event) {
      if (menu.current && !menu.current.contains(e.target as Node))
        menu.current.open = false;
    }
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [statistics, history, goal, awards, leaderboard]);

  useEffect(() => {
    const t = setInterval(() => tick(Date.now() + offset.current), 30000);
    return () => clearInterval(t);
  }, []);
  function open(n: string) {
    if (['login', 'register', 'settings'].includes(n)) location.assign('/' + n);
    else setPanel(n);
  }
  function edit(deck?: Set14, card?: Card) {
    if (!student) return open('login');
    notice('');
    show({ deck, card });
    dialog.current?.showModal();
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    notice('');
    warn('');
    try {
      await fn();
    } catch (e) {
      const m = e instanceof Error ? e.message : 'Không thể lưu.';
      if (dialog.current?.open) notice(m);
      else warn(m);
    } finally {
      wait(false);
    }
  }
  async function own(d: Set14) {
    if (!d.starter) return d;
    const deck = await request<Deck>(
      'flashcard-decks/starter/' + d.template,
      'POST',
      {},
    );
    const data = await refresh();
    return sets(data).find((x) => x.id === deck.id)!;
  }
  async function save(d: Set14) {
    const current = await own(d);
    await request('flashcard-decks/' + current.id, 'PATCH', {
      saved: !current.saved,
    });
    await refresh();
  }
  const due = (c: Card) => Date.parse(c.due_at) <= now;
  const today = library?.cards.filter(due) || [];

  async function enter(deck: Set14) {
    const d = await own(deck);
    location.assign('/flashcards/' + d.id);
  }
  function learn() {
    location.assign('/flashcards/review');
  }
  const selectedDeck = reviewDeck ? sets(library).find((deck) => !deck.starter && deck.id === reviewDeck) : undefined;
  const reviewCards = reviewDeck ? selectedDeck?.cards.filter(due) ?? [] : today;
  const list = sets(library).map((d) => ({
    ...d,
    n: d.cards.length,
    known: d.cards.filter((c) => c.interval_days > 0).length,
    due: d.cards.filter(due).length,
  }));
  const filtered = list.filter((d) => {
    if (tab === 'saved' ? !d.saved : tab && d.category !== tab) return false;
    const term = search.trim().toLocaleLowerCase();
    if (
      term &&
      ![d.name, d.category, ...d.cards.flatMap((c) => [c.front, c.back])].some(
        (v) => v.toLowerCase().includes(term),
      )
    )
      return false;
    return [
      !d.known ? 0 : d.known === d.n ? 2 : 1,
      topics.indexOf(d.topic),
      d.n < 50 ? 0 : d.n <= 100 ? 1 : 2,
    ].every(
      (k, g) =>
        !checks.some((v) => v.startsWith(g + ':')) ||
        checks.includes(g + ':' + k),
    );
  });
  if (order)
    filtered.sort((a, b) =>
      order === 1
        ? b.n - a.n
        : order === 2
          ? b.due - a.due
          : a.name.localeCompare(b.name, 'vi') * (order === 3 ? 1 : -1),
    );
  const pages = Math.ceil(filtered.length / 6),
    current = Math.min(page, pages || 1);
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
      <Header user={user} open={open} flashcards />
      <main
        className={'wrap tests9 cards14' + (managing ? ' personal24' : '')}
        id="catalog"
      >
        <a href="/">Trang chủ</a>　›　
        {leaderboard || awards || goal || history || statistics ? <><a href="/flashcards">Thư viện Flashcard</a>　›　{leaderboard ? 'Bảng xếp hạng' : awards ? 'Thành tích' : goal ? 'Mục tiêu hằng ngày' : history ? 'Lịch sử ôn tập' : 'Thống kê'}</> : reviewing || practicing ? (<>
          <a href="/flashcards">Thư viện Flashcard</a>　›　<a href="/flashcards/manage">Của tôi</a>　›　{weak ? 'Từ vựng yếu' : practicing ? "Luyện tập" : "Ôn tập"}
        </>) : managing ? (
          <>
            <a href="/flashcards">Thư viện Flashcard</a>　›　Của tôi
          </>
        ) : (
          'Thư viện Flashcard'
        )}
        <div className="hero6">
          <h1>
            {leaderboard ? <>Bảng xếp hạng <em>học tập</em></> : awards ? <>Thành tích <em>học tập</em></> : goal ? <>Mục tiêu <em>Flashcard</em></> : weak ? <>Luyện tập <em>từ vựng yếu</em></> : practicing ? <>Luyện tập <em>Flashcard</em></> : history ? <>Lịch sử ôn <em>Flashcard</em></> : statistics ? <>Thống kê <em>Flashcard</em></> : reviewing ? <>Ôn tập <em>Flashcard</em></> : managing ? (
              <>
                Flashcard <em>của tôi</em>
              </>
            ) : (
              <>
                Thư viện <em>Flashcard</em>
              </>
            )}
          </h1>
          {leaderboard ? 'Tích điểm XP qua mỗi lần ôn thẻ và luyện tập.' : awards ? 'Theo dõi các cột mốc và mở khóa huy hiệu Flashcard.' : goal ? 'Đặt số thẻ muốn ôn mỗi ngày và theo dõi chuỗi ngày học của bạn.' : weak ? 'Ưu tiên những từ bạn trả lời đúng dưới 70% sau ít nhất 3 lượt luyện.' : practicing ? 'Chọn nghĩa đúng hoặc nhập từ tiếng Anh để kiểm tra trí nhớ.' : history ? 'Xem lại từng lần ôn và lịch hẹn của mỗi từ.' : statistics ? 'Theo dõi lịch ôn và mức độ ghi nhớ của bạn.' : reviewing ? 'Lật thẻ, tự đánh giá và ôn lại theo lịch cá nhân.' : managing
            ? 'Quản lý bộ thẻ, bổ sung từ mới và ôn tập mỗi ngày.'
            : 'Học từ mới mỗi ngày, ôn đúng lúc để nhớ lâu hơn.'}
          {!leaderboard && !awards && !goal && !practicing && !history && !statistics && !reviewing && <form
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
              placeholder="Tìm bộ thẻ hoặc từ vựng..."
              aria-label="Tên bộ thẻ"
              value={search}
              onChange={(e) => {
                query(e.target.value);
                go(1);
              }}
            />
            <button className="green6">Tìm kiếm</button>
          </form>}
        </div>
        {leaderboard || awards || goal || history || statistics ? (
          loading ? <p>Đang tải…</p> : student ? (leaderboard ? <Leaderboard/> : awards ? <Achievements/> : goal ? <Goal/> : history ? <ReviewHistory /> : <Statistics />) :
          <p>{error || 'Vui lòng đăng nhập bằng tài khoản học viên.'} <a href="/login">Đăng nhập</a></p>
        ) : reviewing || practicing ? (
          loading ? <p>Đang tải thẻ…</p> : weak && library ? <WeakWords cards={library.cards}/> : practicing && library ? (
            <Practice cards={reviewDeck ? selectedDeck?.cards ?? [] : library.cards} name={selectedDeck?.name ?? 'Tất cả bộ thẻ'} />
          ) : library ? (
            <ReviewSession cards={reviewCards} name={selectedDeck?.name ?? 'Tất cả bộ thẻ'} />
          ) : <p>{error || 'Vui lòng đăng nhập bằng tài khoản học viên.'} <a href="/login">Đăng nhập</a></p>
        ) : managing ? (
          loading ? (
            <p>Đang tải bộ thẻ…</p>
          ) : library ? (
            <Manager
              library={library}
              search={search}
              now={now}
              refresh={async () => {
                const data = await refresh();
                query('');
                return data;
              }}
              study={(cards, name) => {
                notice('');
                show({ study: cards, name });
                dialog.current?.showModal();
              }}
            />
          ) : (
            <p>
              {error || 'Vui lòng đăng nhập bằng tài khoản học viên.'}{' '}
              <a href="/login">Đăng nhập</a>
            </p>
          )
        ) : (
          <>
            {student && (
              <a className="green6" href="/flashcards/manage">
                Quản lý Flashcard của tôi
              </a>
            )}
            <div className="bar6">
              <div className="tabs6" id="types6">
                {['', 'TOEIC', 'IELTS','Giao tiếp', 'saved', 'Của tôi'].map((t) => (
                  <button
                    key={t}
                    className={tab === t ? 'on6' : ''}
                    aria-pressed={tab === t}
                    disabled={t === 'saved' && loading}
                    onClick={() => {
                      choose(t);
                      go(1);
                    }}
                  >
                    {t === 'saved' ? <>{icon('mark')} Đã lưu</> : t || 'Tất cả'}
                  </button>
                ))}
              </div>
              <div className="tabs6">
                <button className="green6" id="new14" onClick={() => edit()}>
                  ＋ Tạo bộ thẻ
                </button>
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
                  <h2 id="count6">
                    {loading
                      ? 'Đang tải…'
                      : !student
                        ? 'Thư viện cá nhân'
                        : filtered.length
                          ? filtered.length + ' bộ thẻ'
                          : 'Chưa có bộ thẻ phù hợp'}
                  </h2>
                  <button
                    id="history9"
                    className="flex9"
                    disabled={!today.length || busy}
                    onClick={learn}
                  >
                    {icon('history')} Ôn hôm nay <b>{today.length}</b>
                  </button>
                </div>
                {!loading && !student && (
                  <button className="green6" onClick={() => open('login')}>
                    Đăng nhập để học Flashcard
                  </button>
                )}
                <div id="list6">
                  {filtered.slice((current - 1) * 6, current * 6).map((d) => {
                    const j = d.template
                      ? [
                          'business',
                          'academic',
                          'daily',
                          'travel',
                          'nature',
                          'office',
                          'education',
                        ].indexOf(d.template) % 6
                      : 5;
                    const [light, tone, bg] = palette[j < 0 ? 5 : j],
                      pc = d.n ? Math.round((100 * d.known) / d.n) : 0;
                    return (
                      <article
                        key={d.id}
                        className="exam9"
                        style={
                          {
                            '--light': light,
                            '--tone': tone,
                            '--bg': bg,
                          } as CSSProperties
                        }
                      >
                        {d.cover_id&&<img alt="" style={{width:"100%",height:100,borderRadius:15,objectFit:"cover"}} src={"/api/auth/flashcard-media?id="+d.cover_id}/>}
                        <div className="line9">
                          <strong className="flex9">
                            <span className="ico9">
                              {glyph[j] ? (
                                <svg
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="white"
                                  strokeWidth="1.9"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <path d={glyph[j]} />
                                </svg>
                              ) : (
                                badge(j === 1 ? 'read' : 'write')
                              )}
                            </span>
                            {d.category}
                          </strong>
                          <div className="flex9">
                            {!d.template && d.id !== 'loose' && (
                              <button
                                className="mark9"
                                aria-label="Thêm từ"
                                title="Thêm từ"
                                onClick={() => edit(d)}
                              >
                                ＋
                              </button>
                            )}
                            {d.id !== 'loose' && (
                              <button
                                disabled={busy}
                                className="mark9"
                                aria-label={'Lưu ' + d.name}
                                aria-pressed={d.saved}
                                onClick={() => run(() => save(d))}
                              >
                                {icon('mark')}
                              </button>
                            )}
                          </div>
                        </div>
                        <h3>
                          <button
                            className="deckLink"
                            disabled={busy}
                            onClick={() => run(() => enter(d))}
                          >
                            {d.name}
                          </button>
                        </h3>
                        <div className="detail14">
                          <b>{d.topic}</b>
                          {d.n} thẻ
                        </div>
                        <div className="line9 stat14">
                          <span>
                            Đã nhớ {d.known}/{d.n}
                          </span>
                          <b>{pc}%</b>
                        </div>
                        <div className="progress14">
                          <div style={{ width: pc + '%' }} />
                        </div>
                        <div className="line9 foot9">
                          {d.due ? (
                            <span className="flex9 due14">
                              {icon('clock')}
                              {d.due} đến hạn
                            </span>
                          ) : (
                            <span>
                              {d.starter || !d.n ? 'Chưa học' : 'Đã ôn hôm nay'}
                            </span>
                          )}
                          <button
                            className="green6"
                            disabled={busy}
                            onClick={() => run(() => enter(d))}
                          >
                            {!d.n
                              ? 'Thêm từ'
                              : d.starter
                                ? 'Học ngay'
                                : !d.due
                                  ? 'Xem lại'
                                  : d.known
                                    ? 'Học tiếp'
                                    : 'Học ngay'}{' '}
                            →
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
                {pages > 1 && (
                  <div className="pages6">
                    {Array.from({ length: pages }, (_, i) => (
                      <button
                        key={i}
                        className={current === i + 1 ? 'on6' : ''}
                        onClick={() => {
                          go(i + 1);
                          document
                            .getElementById('count6')
                            ?.scrollIntoView({ block: 'center' });
                        }}
                      >
                        {i + 1}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
        <dialog
          id="info6"
          ref={dialog}
          onClose={() => {
            show(undefined);
            notice('');
          }}
          onCancel={(e) => {
            if (busy) e.preventDefault();
          }}
        >
          {view?.study ? (
            <Study
              name={view.name!}
              cards={view.study}
              edit={(c) => edit(view.deck, c)}
              now={now}
              busy={busy}
              run={run}
              update={async () => {
                await refresh();
              }}
            />
          ) : (
            view && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const v = Object.fromEntries(new FormData(e.currentTarget));
                  const { name, topic, ...card } = v;
                  void run(async () => {
                    if (view.card)
                      await request(
                        'flashcards/' + view.card.id,
                        'PATCH',
                        card,
                      );
                    else if (view.deck)
                      await request(
                        'flashcard-decks/' + view.deck.id + '/cards',
                        'POST',
                        card,
                      );
                    else
                      await request('flashcard-decks', 'POST', {
                        name,
                        topic,
                        firstCard: card,
                      });
                    dialog.current?.close();
                    if (!view.card) {
                      choose('Của tôi');
                      check([]);
                      query('');
                      sort(0);
                      go(1);
                    }
                    await refresh();
                  });
                }}
              >
                <h2>
                  {view.card
                    ? 'Chỉnh sửa thẻ'
                    : view.deck
                      ? 'Thêm từ · ' + view.deck.name
                      : 'Tạo bộ thẻ cá nhân'}
                </h2>
                {!view.deck && !view.card && (
                  <>
                    <label>
                      Tên bộ thẻ
                      <input
                        name="name"
                        required
                        maxLength={150}
                        pattern=".*\S.*"
                        placeholder="Tiếng Anh mỗi ngày"
                      />
                    </label>
                    <label>
                      Chủ đề
                      <select name="topic" defaultValue="Đời sống">
                        {topics.map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
                <CardFields card={view.card} />
                <button className="green6" disabled={busy}>
                  {view.card
                    ? 'Lưu thay đổi'
                    : view.deck
                      ? 'Thêm từ'
                      : 'Tạo bộ thẻ'}
                </button>
              </form>
            )
          )}
          {msg && <p role="alert">{msg}</p>}
          <button
            className="green6"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            Đóng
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
            refresh={async () => {
              await refresh();
            }}
            account={user}
            elapsed={elapsed}
          />
        ) : (
          <Panel name={panel} open={open} signedIn={!!user} />
        ))}
    </div>
  );
}
