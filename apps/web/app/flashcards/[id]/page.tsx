'use client';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { Header } from '../../home/header';
import { Footer } from '../../home/footer';
import { Panel } from '../../home/panel';
import { policies } from '../../home/policies';
import { StudentDialog } from '../../student/dialog';
import { loadAccount, request, type Account } from '../../student/client';
import { CardFields, type Card } from '../study';
import { sets, type Library, type Set14 } from '../library';
import { Practice } from './practice';
import '../../student/student.css';
import './detail.css';

const paths = {
  case: 'M3 7h18v14H3zM8 7V4h8v3M3 11q9 6 18 0M12 13v3',
  save: 'M6 3h12v18l-6-4-6 4z',
  volume: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14',
  prev: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  repeat: 'M3 4v6h6M3 10a9 9 0 1 1 1 7',
  check: 'M4 12l5 5L20 6',
  quiz: 'M5 4h14v17H5zM9 2h6v5H9zM8 13l3 3 5-6',
  pen: 'M4 20l5-1 12-12-5-5L4 15zM13 5l5 5',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  x: 'M6 6l12 12M6 18 18 6',
};

function ic(k: keyof typeof paths, w = 19) {
  return (
    <svg
      width={w}
      height={w}
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d={paths[k]} />
    </svg>
  );
}
const names = ['Đã nhớ', 'Đang học', 'Chưa học'],
  colors = ['#009a78', '#ffa33b', '#ceded8'],
  ink = ['#007459', '#a55300', '#526a63'],
  paper = ['#dbf7ed', '#fff0df', '#edf2f0'];
const status = (c: Card) =>
  c.interval_days > 0 ? 0 : c.last_reviewed_at ? 1 : 2;
type Modal = 'quiz' | 'write' | 'add' | Card;
export default function Page() {
  const { id } = useParams<{ id: string }>();
  return <Detail id={id} key={id} />;
}
function Detail({ id }: { id: string }) {
  const [deck, update] = useState<Set14>(),
    [user, account] = useState<Account | null>(null),
    [panel, setPanel] = useState(''),
    [error, warn] = useState(''),
    [busy, wait] = useState(false),
    [modal, show] = useState<Modal>(),
    [tab, select] = useState(-1),
    [search, query] = useState(''),
    [index, go] = useState(0),
    [back, flip] = useState(false),
    [now, tick] = useState(0),
    [toast, say] = useState('');
  const elapsed = useRef(0),
    dialog = useRef<HTMLDialogElement>(null),
    player = useRef<HTMLAudioElement | null>(null),
    offset = useRef(0),
    stage = useRef<HTMLElement>(null);
  const cards = deck?.cards ?? [],
    n = cards.length,
    c = cards[index],
    loose = id === 'loose';
  const due = c && Date.parse(c.due_at) <= now;
  const counts = names.map(
    (_, i) => cards.filter((item) => status(item) === i).length,
  );
  const visible = cards.filter(
    (item) =>
      (tab < 0 || tab === status(item)) &&
      [item.front, item.back, item.part_of_speech, item.phonetic, item.example]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const quizReady = new Set(cards.map((item) => item.back)).size >= 2;
  async function refresh() {
    const data = await request<Library>('flashcard-decks/library');
    const d = sets(data).find((item) => item.id === id && !item.starter);
    if (!d) throw Error('Không tìm thấy bộ thẻ trong thư viện của bạn.');
    offset.current = Date.parse(data.now) - Date.now();
    tick(Date.parse(data.now));
    update(d);
    go(0);
    flip(false);
    warn('');
  }
  useEffect(() => {
    loadAccount()
      .then(account)
      .catch(() => {});
    refresh().catch((e) => warn(e.message));
    const timer = setInterval(() => tick(Date.now() + offset.current), 10000);
    return () => {
      clearInterval(timer);
      player.current?.pause();
    window.speechSynthesis?.cancel();
    };
  }, [id]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => say(''), 2700);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (modal) dialog.current?.showModal();
  }, [modal]);
  function open(v: string) {
    if (['login', 'register', 'settings'].includes(v)) location.assign('/' + v);
    else setPanel(v);
  }
  function speak(item: Card) {
    player.current?.pause();
    window.speechSynthesis?.cancel();
    if (item.audio_id) {
      const audio = new Audio('/api/auth/flashcard-media?id=' + item.audio_id);
      player.current = audio;
      void audio.play().catch(() => say('Không phát được audio.'));
      return;
    }
    if (!window.speechSynthesis) {
      say('Trình duyệt chưa hỗ trợ phát âm.');
      return;
    }
    speechSynthesis.cancel();
    const voice = new SpeechSynthesisUtterance(item.front);
    voice.lang = 'en-GB';
    voice.rate = 0.85;
    voice.onerror = (e) => {
      if (!['canceled', 'interrupted'].includes(e.error))
        say(
          'Không phát được âm thanh. Hãy kiểm tra giọng đọc tiếng Anh trên thiết bị.',
        );
    };
    speechSynthesis.speak(voice);
  }
  function move(i: number) {
    player.current?.pause();
    window.speechSynthesis?.cancel();
    go((i + n) % n);
    flip(false);
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    warn('');
    try {
      await fn();
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Thao tác chưa thành công.');
    } finally {
      wait(false);
    }
  }
  async function rate(known: boolean) {
    if (!due || !deck) return;
    const review = await request<{
      interval_days: number;
      due_at: string;
      reviewed_at: string;
    }>('flashcards/' + c.id + '/review', 'POST', {
      rating: known ? 'good' : 'again',
      clientRequestId: crypto.randomUUID(),
    });
    const changed = cards.map((item) =>
      item.id === c.id
        ? {
            ...item,
            interval_days: review.interval_days,
            due_at: review.due_at,
            last_reviewed_at: review.reviewed_at,
          }
        : item,
    );
    update({ ...deck, cards: changed });
    const next = changed
      .map((_, i) => (index + 1 + i) % n)
      .find((i) => Date.parse(changed[i].due_at) <= now);
    move(next ?? index + 1);
    if (next === undefined) say('Bạn đã ôn hết các thẻ đến hạn.');
  }
  async function save() {
    if (!deck) return;
    const saved = !deck.saved;
    await request('flashcard-decks/' + id, 'PATCH', { saved });
    update({ ...deck, saved });
  }
  async function store(form: FormData) {
    if (!deck) return;
    const editing = typeof modal === 'object' ? modal : null;
    const fields = Object.fromEntries(
      [...form.entries()].map(([k, v]) => [k, String(v).trim()]),
    );
    if (!fields.front || !fields.back) throw Error('Hãy nhập từ và nghĩa.');
    const saved = await request<Card>(
      editing
        ? 'flashcards/' + editing.id
        : loose
          ? 'flashcards'
          : 'flashcard-decks/' + id + '/cards',
      editing ? 'PATCH' : 'POST',
      fields,
    );
    const changed = editing
      ? cards.map((item) =>
          item.id === editing.id ? { ...item, ...saved } : item,
        )
      : [...cards, saved];
    update({ ...deck, cards: changed });
    go(changed.findIndex((item) => item.id === saved.id));
    flip(false);
    query('');
    select(-1);
    tick(Date.now() + offset.current);
    dialog.current?.close();
    say('Đã lưu từ vựng.');
  }
  return (
    <div id={user?.roles.includes('student') ? 'student' : undefined}>
      <Header user={user} open={open} flashcards />
      <main className="wrap" id="d15">
        <div className="crumb15">
          <a href="/">Trang chủ</a> ›{' '}
          <a href="/flashcards">Thư viện Flashcard</a>
          {deck && <span>›　{deck.name}</span>}
        </div>
        {error && !modal && (
          <div className="warning15" role="alert">
            {error} <button onClick={() => location.reload()}>Tải lại</button>
          </div>
        )}
        {!deck && !error && <p>Đang tải bộ thẻ…</p>}
        {deck && (
          <>
            <div className="r15 head15">
              <div className="f15">
                <div className="disk15">{ic('case', 27)}</div>
                <div>
                  <h1>{deck.name}</h1>
                  <div className="meta15">
                    <b className="chip15">{deck.category}</b>
                    {deck.topic} · {n} thẻ
                  </div>
                </div>
              </div>
              <div className="f15">
                {!loose && (
                  <button
                    disabled={busy}
                    className="round15"
                    aria-label="Lưu bộ thẻ"
                    aria-pressed={deck.saved}
                    onClick={() => run(save)}
                  >
                    {ic('save')}
                  </button>
                )}
                <button
                  className="primary15"
                  disabled={busy}
                  onClick={() => show('add')}
                >
                  ＋ Thêm từ
                </button>
              </div>
            </div>
            {!c ? (
              <section className="sheet15">
                Bộ thẻ đang trống. Chọn “Thêm từ” để bắt đầu.
              </section>
            ) : (
              <>
                <div className="layout15">
                  <section className="sheet15 stage15" ref={stage}>
                    <div className="space15">
                      <button
                        className="round15 voice15"
                        aria-label="Nghe phát âm"
                        onClick={() => speak(c)}
                      >
                        {ic('volume')}
                      </button>
                      <button
                        id="flip15"
                        key={c.id}
                        aria-pressed={back}
                        onClick={() => flip(!back)}
                      >
                        <span className="core15">
                          <span
                            aria-hidden={back}
                            className={
                              'face15 ' + (c.front.length > 30 ? 'long15' : '')
                            }
                          >
                            <span className="ordinal15">
                              {index + 1} / {n}
                            </span>
                            {c.part_of_speech && (
                              <span className="chip15">{c.part_of_speech}</span>
                            )}
                            {c.image_id && <img src={'/api/auth/flashcard-media?id='+c.image_id} alt="" style={{height:76,maxWidth:'75%',objectFit:'contain'}}/>}
                            <strong lang="en">{c.front}</strong>
                            <span className="ipa15">{c.phonetic}</span>
                            <small>{ic('repeat', 16)} Nhấn để lật thẻ</small>
                          </span>
                          <span
                            aria-hidden={!back}
                            className={
                              'face15 back15 ' +
                              (c.back.length + (c.example?.length ?? 0) > 120
                                ? 'long15'
                                : '')
                            }
                          >
                            <strong>{c.back}</strong>
                            <em lang="en">{c.example}</em>
                            <small>{ic('repeat', 16)} Lật lại</small>
                          </span>
                        </span>
                      </button>
                    </div>
                    <div className="r15">
                      <button
                        className="round15 nav15"
                        disabled={busy || n === 1}
                        aria-label="Thẻ trước"
                        onClick={() => move(index - 1)}
                      >
                        {ic('prev')}
                      </button>
                      {due ? (
                        <div className="action15">
                          <button
                            className="again15"
                            disabled={busy}
                            onClick={() => run(() => rate(false))}
                          >
                            {ic('repeat', 18)} Chưa nhớ
                          </button>
                          <button
                            className="good15"
                            disabled={busy}
                            onClick={() => run(() => rate(true))}
                          >
                            {ic('check', 18)} Đã nhớ
                          </button>
                        </div>
                      ) : (
                        <small className="hint15">
                          Ôn lại lúc{' '}
                          {new Date(c.due_at).toLocaleString('vi-VN')}
                        </small>
                      )}
                      <button
                        className="round15 nav15"
                        disabled={busy || n === 1}
                        aria-label="Thẻ tiếp theo"
                        onClick={() => move(index + 1)}
                      >
                        {ic('next')}
                      </button>
                    </div>
                  </section>
                  <aside className="sheet15 side15">
                    <div className="r15">
                      <h2>Tiến độ học</h2>
                      <span className="chip15">
                        {counts[0]}/{n} thẻ
                      </span>
                    </div>
                    <div className="f15" style={{ gap: 24 }}>
                      <div
                        className="ring15"
                        style={{
                          background: `conic-gradient(${colors[0]} ${(counts[0] * 100) / n}%,${colors[1]} 0 ${((counts[0] + counts[1]) * 100) / n}%,${colors[2]} 0)`,
                        }}
                      >
                        <b>{Math.round((100 * counts[0]) / n)}%</b>
                      </div>
                      <div className="lines15">
                        {names.map((name, i) => (
                          <span key={name}>
                            <i style={{ background: colors[i] }} />
                            {name}
                            <b>{counts[i]}</b>
                          </span>
                        ))}
                      </div>
                    </div>
                    <h2>Chế độ luyện tập</h2>
                    <div>
                      <button
                        className="mode15"
                        disabled={busy || !quizReady}
                        onClick={() => show('quiz')}
                      >
                        <i
                          className="disk15"
                          style={{
                            background:
                              'linear-gradient(135deg,#ad95fa,#6c51d6)',
                          }}
                        >
                          {ic('quiz')}
                        </i>
                        <span>
                          Trắc nghiệm
                          <small>
                            {quizReady
                              ? 'Chọn nghĩa đúng của từ'
                              : 'Cần ít nhất hai nghĩa khác nhau'}
                          </small>
                        </span>
                        {ic('next', 16)}
                      </button>
                      <button
                        className="mode15"
                        disabled={busy}
                        onClick={() => show('write')}
                      >
                        <i
                          className="disk15"
                          style={{
                            background:
                              'linear-gradient(135deg,#ffb24e,#ee7632)',
                          }}
                        >
                          {ic('pen')}
                        </i>
                        <span>
                          Luyện viết<small>Nhập từ tiếng Anh theo nghĩa</small>
                        </span>
                        {ic('next', 16)}
                      </button>
                    </div>
                  </aside>
                </div>
                <section className="sheet15 words15">
                  <div className="r15">
                    <h2>
                      Danh sách từ vựng <small>({visible.length})</small>
                    </h2>
                    <label className="search15">
                      {ic('search')}
                      <input
                        id="search15"
                        type="search"
                        aria-label="Tìm từ"
                        placeholder="Tìm từ hoặc nghĩa…"
                        value={search}
                        onChange={(e) => query(e.target.value)}
                      />
                    </label>
                  </div>
                  <div className="tabs15">
                    {['Tất cả', ...names].map((t, i) => (
                      <button
                        key={t}
                        aria-pressed={tab === i - 1}
                        className={tab === i - 1 ? 'selected15' : ''}
                        onClick={() => select(i - 1)}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  <div>
                    {!visible.length && <small>Không có từ phù hợp.</small>}
                    {visible.map((item) => {
                      const s = status(item),
                        pos = item.part_of_speech;
                      return (
                        <div key={item.id} className="word15">
                          <div className="f15">
                            <button
                              className="round15"
                              aria-label={'Nghe ' + item.front}
                              onClick={() => speak(item)}
                            >
                              {ic('volume', 17)}
                            </button>
                            <div>
                              <button
                                className="jump15"
                                disabled={busy}
                                onClick={() => {
                                  move(cards.indexOf(item));
                                  stage.current?.scrollIntoView({
                                    behavior: 'smooth',
                                  });
                                }}
                              >
                                {item.front}
                              </button>
                              {pos && (
                                <span
                                  className="chip15"
                                  style={
                                    pos === 'Động từ'
                                      ? {
                                          background: '#eee8ff',
                                          color: '#6748bc',
                                        }
                                      : pos === 'Tính từ'
                                        ? {
                                            background: '#ffefdd',
                                            color: '#a35506',
                                          }
                                        : {
                                            background: '#e2f1ff',
                                            color: '#306fb8',
                                          }
                                  }
                                >
                                  {pos}
                                </span>
                              )}
                              <small>{item.phonetic}</small>
                            </div>
                          </div>
                          <div>
                            {item.back}
                            <small>{item.example}</small>
                          </div>
                          <div>
                            <span
                              className="chip15"
                              style={{ background: paper[s], color: ink[s] }}
                            >
                              {names[s]}
                            </span>
                          </div>
                          <div>
                            <button
                              className="edit15"
                              aria-label={'Sửa ' + item.front}
                              disabled={busy}
                              onClick={() => show(item)}
                            >
                              {ic('pen', 17)}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </>
            )}
          </>
        )}
        {toast && (
          <div id="msg15" role="status">
            {toast}
          </div>
        )}
        <dialog
          id="modal15"
          ref={dialog}
          onClose={() => {
            show(undefined);
            warn('');
          }}
          onCancel={(e) => {
            if (busy) e.preventDefault();
          }}
        >
          {modal && (
            <>
              <div className="r15">
                <h2>
                  {modal === 'quiz'
                    ? 'Trắc nghiệm'
                    : modal === 'write'
                      ? 'Luyện viết'
                      : modal === 'add'
                        ? 'Thêm từ mới'
                        : 'Chỉnh sửa từ'}
                </h2>
                <button
                  disabled={busy}
                  aria-label="Đóng"
                  className="round15"
                  onClick={() => dialog.current?.close()}
                >
                  {ic('x')}
                </button>
              </div>
              {modal === 'write' || modal === 'quiz' ? (
                <Practice
                  cards={cards}
                  start={index}
                  write={modal === 'write'}
                />
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const values = new FormData(e.currentTarget);
                    void run(() => store(values));
                  }}
                >
                  <CardFields card={modal === 'add' ? undefined : modal} />
                  {error && (
                    <p role="alert" className="warning15">
                      {error}
                    </p>
                  )}
                  <button className="primary15" disabled={busy}>
                    Lưu từ
                  </button>
                </form>
              )}
            </>
          )}
        </dialog>
      </main>
      <Footer student={!!user?.roles.includes('student')} open={open} />
      {panel &&
        (user?.roles.includes('student') && !Object.hasOwn(policies, panel) ? (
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
