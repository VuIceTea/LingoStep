'use client';
import { useEffect, useRef, useState } from 'react';
import { Header } from '../home/header';
import { Footer } from '../home/footer';
import { Panel } from '../home/panel';
import { policies } from '../home/policies';
import { StudentDialog } from '../student/dialog';
import { loadAccount, request, type Account } from '../student/client';
import { Save, type Entry, type Brief } from './save';
import '../student/student.css';
import '../courses/courses.css';
import '../tests/tests.css';
import './dictionary.css';
const paths = {
  audio: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14',
  mark: 'M6 3h12v18l-6-4-6 4z',
  add: 'M6 6h15v15H6zM3 16V3h13M10 13h7m-3.5-3.5v7',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  tree: 'M12 3v9M4 17v-5h16v5M12 12v5M9 3h6v4H9zM2 17h4v4H2zM10 17h4v4h-4zM18 17h4v4h-4z',
  close: 'M6 6l12 12M6 18 18 6',
};

function ico(k: keyof typeof paths, n = 18) {
  return (
    <svg
      width={n}
      height={n}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={paths[k]} />
    </svg>
  );
}
type Mine = { recent: Brief[]; saved: Brief[] };
const empty: Mine = { recent: [], saved: [] };
function highlight(text: string, word: string) {
  const start = text.toLowerCase().indexOf(word);
  if (start < 0) return text;
  const end = start + word.length;
  return (
    <>
      {text.slice(0, start)}
      <strong>{text.slice(start, end)}</strong>
      {text.slice(end)}
    </>
  );
}
function speak(text: string, lang: string, tell: (msg: string) => void) {
  if (!window.speechSynthesis) {
    tell('Trình duyệt chưa hỗ trợ đọc từ.');
    return;
  }
  speechSynthesis.cancel();
  const voice = new SpeechSynthesisUtterance(text);
  voice.lang = lang;
  voice.rate = 0.85;
  voice.voice =
    speechSynthesis.getVoices().find((v) => v.lang === lang) ?? null;
  voice.onerror = (e) => {
    if (!['interrupted', 'canceled'].includes(e.error))
      tell('Thiết bị chưa có giọng đọc phù hợp.');
  };
  speechSynthesis.speak(voice);
}
export default function Dictionary() {
  const [user, account] = useState<Account | null>(),
    [panel, setPanel] = useState(''),
    [entry, set] = useState<Entry>(),
    [text, type] = useState('improve'),
    [query, search] = useState(''),
    [matches, suggest] = useState<Brief[]>([]),
    [mine, personal] = useState<Mine>(empty),
    [tab, choose] = useState(0),
    [side, toggle] = useState(false),
    [adding, add] = useState(false),
    [toast, say] = useState(''),
    [error, fail] = useState(''),
    [pending, wait] = useState(false),
    [saving, lock] = useState(false);
  const elapsed = useRef(0),
    seq = useRef(0),
    historySeq = useRef(0),
    form = useRef<HTMLFormElement>(null);
  const student = !!user?.roles.includes('student'),
    word = entry?.word || '',
    saved = mine.saved.some((v) => v.word === word);
  function open(n: string) {
    if (['login', 'register', 'settings'].includes(n)) location.assign('/' + n);
    else setPanel(n);
  }
  async function refresh() {
    const id = ++historySeq.current;
    const data = await request<Mine>('dictionary/mine');
    if (id === historySeq.current) personal(data);
  }
  useEffect(() => {
    let live = true;
    loadAccount()
      .then((u) => {
        if (live) account(u);
      })
      .catch(() => {
        if (live) account(null);
      });
    void lookup(
      new URLSearchParams(location.search).get('q')?.trim().slice(0, 100) ||
        'improve',
      false,
    );
    function outside(e: Event) {
      if (!form.current?.contains(e.target as Node)) search('');
    }
    document.addEventListener('click', outside);
    return () => {
      live = false;
      seq.current++;
      document.removeEventListener('click', outside);
      window.speechSynthesis?.cancel();
    };
  }, []);
  useEffect(() => {
    if (user) void refresh().catch(() => say('Chưa tải được lịch sử tra cứu.'));
    else if (user === null) {
      try {
        personal(
          JSON.parse(localStorage.getItem('ls-dict-guest') || 'null') ?? empty,
        );
      } catch {}
    }
  }, [user]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => say(''), 3000);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    suggest([]);
    if (!query.trim()) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch(
          '/api/dictionary?mode=suggest&q=' + encodeURIComponent(query.trim()),
          { signal: abort.signal },
        );
        if (r.ok) {
          const rows = await r.json();
          if (!abort.signal.aborted) suggest(rows);
        }
      } catch {}
    }, 220);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query]);
  async function remember(d: Entry, flag?: boolean) {
    if (user) {
      const id = ++historySeq.current;
      try {
        const data = await request<Mine>('dictionary/mine', 'POST', {
          word: d.word,
          saved: flag,
        });
        if (id === historySeq.current) personal(data);
      } catch {
        say('Chưa lưu được từ. Vui lòng thử lại.');
        return;
      }
    } else if (user === null) {
      const record = {
        word: d.word,
        meaning: d.senses[0].meaning,
        pos: d.senses[0].pos,
      };
      const insert = (rows: Brief[]) => [
        record,
        ...rows.filter((r) => r.word !== d.word),
      ];
      const next = {
        recent: insert(mine.recent).slice(0, 5),
        saved:
          flag === undefined
            ? mine.saved
            : flag
              ? insert(mine.saved)
              : mine.saved.filter((v) => v.word !== d.word),
      };
      personal(next);
      try {
        localStorage.setItem('ls-dict-guest', JSON.stringify(next));
      } catch {}
    }
    if (flag !== undefined) say(flag ? 'Đã lưu từ ' + d.word : 'Đã bỏ lưu');
  }
  async function lookup(v: string, track = true) {
    const q = v.trim();
    if (!q) return;
    const id = ++seq.current;
    search('');
    type(q);
    wait(true);
    fail('');
    try {
      const r = await fetch('/api/dictionary?q=' + encodeURIComponent(q));
      if (!r.ok)
        throw Error(
          r.status === 404
            ? 'Chưa tìm thấy từ này. Hãy kiểm tra chính tả hoặc thử dạng nguyên mẫu.'
            : r.status === 429
              ? 'Bạn tra quá nhanh, vui lòng chờ một chút.'
              : 'Chưa kết nối được từ điển.',
        );
      const d: Entry = await r.json();
      if (seq.current !== id) return;
      set(d);
      type(d.word);
      choose(0);
      if (track) {
        window.history.replaceState(
          null,
          '',
          '/dictionary?q=' + encodeURIComponent(d.word),
        );
        void remember(d);
        document
          .getElementById('entry16')
          ?.scrollIntoView({ block: 'nearest' });
      }
    } catch (e) {
      if (seq.current === id) {
        set(undefined);
        fail(e instanceof Error ? e.message : 'Không tải được từ điển.');
      }
    } finally {
      if (seq.current === id) wait(false);
    }
  }
  function item(v: Brief, tag = false) {
    return (
      <button
        type="button"
        key={v.word}
        className="item16"
        onClick={() => lookup(v.word)}
      >
        <span>
          {v.word}
          <small>{v.meaning}</small>
        </span>
        {tag ? (
          <span className="tag16 purple16">{v.pos}</span>
        ) : (
          ico('arrow', 16)
        )}
      </button>
    );
  }
  return (
    <div id={student ? 'student' : undefined}>
      <Header user={user ?? null} open={open} dictionary />
      <main className="wrap tests9 dict16" id="catalog">
        <div className="crumb16">
          <span>
            <a href="/">Trang chủ</a>　›　Từ điển Anh – Việt
          </span>
          <button onClick={() => open('verify')}>
            Tra cứu giấy xác nhận →
          </button>
        </div>
        <div className="hero6">
          <h1>
            Từ điển <em>Anh – Việt</em>
          </h1>
          Tra nghĩa, nghe phát âm và lưu từ vào Flashcard.
          <form
            className="find6"
            ref={form}
            onSubmit={(e) => {
              e.preventDefault();
              void lookup(text);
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
              id="term16"
              type="search"
              maxLength={100}
              required
              autoComplete="off"
              placeholder="Nhập từ tiếng Anh…"
              aria-label="Từ tiếng Anh"
              value={text}
              onKeyDown={(e) => {
                if (e.key === 'Escape') search('');
              }}
              onChange={(e) => {
                seq.current++;
                wait(false);
                type(e.target.value);
                search(e.target.value);
              }}
            />
            <button className="green6">Tra từ</button>
            {!!matches.length && (
              <div id="suggest16">{matches.map((v) => item(v))}</div>
            )}
          </form>
        </div>
        <div id="d16">
          <article id="entry16" aria-live="polite">
            {pending ? (
              'Đang tra từ…'
            ) : error ? (
              <>
                <h3>{error}</h3>
                <div className="chips16 related16">
                  {['improve', 'deadline', 'evidence', 'budget'].map((t) => (
                    <button key={t} onClick={() => lookup(t)}>
                      {t}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              entry && (
                <>
                  <div className="row16 title16">
                    <div className="pair16">
                      <h2>{word}</h2>
                      <span className="tag16">{entry.senses[0].pos}</span>
                    </div>
                    <div className="pair16">
                      <button
                        className="round16"
                        aria-label="Lưu từ"
                        aria-pressed={saved}
                        disabled={saving || user === undefined}
                        onClick={async () => {
                          lock(true);
                          await remember(entry, !saved);
                          lock(false);
                        }}
                      >
                        {ico('mark', 20)}
                      </button>
                      <button
                        id="add16"
                        className="btn16"
                        disabled={user === undefined}
                        onClick={() => add(true)}
                      >
                        {ico('add', 19)} Thêm vào Flashcard
                      </button>
                    </div>
                  </div>
                  <div className="pair16 pron16">
                    {[entry.uk, entry.us].map((p, i) => (
                      <button
                        className="sound16"
                        key={i}
                        onClick={() => speak(word, i ? 'en-US' : 'en-GB', say)}
                      >
                        <b>{i ? 'US' : 'UK'}</b>
                        {p}
                        {ico('audio')}
                      </button>
                    ))}
                  </div>
                  <div id="tabs16">
                    {['Nghĩa của từ', 'Ví dụ', 'Cụm từ'].map((name, i) => (
                      <button
                        key={name}
                        className={tab === i ? 'sel16' : ''}
                        aria-pressed={tab === i}
                        onClick={() => choose(i)}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                  {tab === 2 ? (
                    entry.phrases.length ? (
                      entry.phrases.map((phrase, i) => (
                        <div key={phrase} className="definition16">
                          <i>{i + 1}</i>
                          <h3>
                            {phrase}
                            <button
                              className="speak16"
                              aria-label="Nghe cụm từ"
                              onClick={() => speak(phrase, 'en-GB', say)}
                            >
                              {ico('audio')}
                            </button>
                          </h3>
                        </div>
                      ))
                    ) : (
                      <small>Chưa có cụm từ cho mục này.</small>
                    )
                  ) : (
                    <>
                      {tab === 1 && !entry.senses.some((s) => s.example) && (
                        <small>Chưa có câu ví dụ cho từ này.</small>
                      )}
                      {entry.senses.map((s, i) =>
                        tab === 1 && !s.example ? null : (
                          <div className="definition16" key={i}>
                            <i>{i + 1}</i>
                            <div>
                              {tab === 0 && (
                                <>
                                  <h3>
                                    {s.meaning}
                                    {s.pos !== entry.senses[0].pos && (
                                      <span className="tag16">{s.pos}</span>
                                    )}
                                  </h3>
                                  {s.gloss && <p>{s.gloss}</p>}
                                </>
                              )}
                              {s.example && (
                                <div className="example16">
                                  {highlight(s.example, word)}
                                  <button
                                    className="speak16"
                                    aria-label="Nghe ví dụ"
                                    onClick={() =>
                                      speak(s.example, 'en-GB', say)
                                    }
                                  >
                                    {ico('audio', 16)}
                                  </button>
                                  <small>{s.translation}</small>
                                </div>
                              )}
                            </div>
                          </div>
                        ),
                      )}
                    </>
                  )}
                  {!!entry.related.length && (
                    <div className="related16">
                      <h3>Từ gần nghĩa</h3>
                      <div className="chips16">
                        {entry.related.map((x) => (
                          <button key={x} onClick={() => lookup(x)}>
                            {x}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )
            )}
          </article>
          <aside>
            <section>
              <div id="side16">
                {['Tra gần đây', 'Đã lưu'].map((t, i) => (
                  <button
                    key={t}
                    className={side === !!i ? 'sel16' : ''}
                    onClick={() => toggle(!!i)}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div id="list16">
                {(side ? mine.saved : mine.recent).map((v) => item(v))}
                {!(side ? mine.saved : mine.recent).length && (
                  <small>
                    {side
                      ? 'Bạn chưa lưu từ nào.'
                      : 'Các từ bạn tra sẽ xuất hiện tại đây.'}
                  </small>
                )}
              </div>
            </section>
            {entry && (
              <section className="family16">
                <div className="pair16">
                  <i className="disk16">{ico('tree', 22)}</i>
                  <h3>{entry.family.length ? 'Họ từ' : 'Khám phá thêm'}</h3>
                </div>
                {(entry.family.length
                  ? entry.family
                  : entry.more.length
                    ? entry.more
                    : [
                        {
                          word: 'improve',
                          meaning: 'Cải thiện',
                          pos: 'Động từ',
                        },
                        {
                          word: 'evidence',
                          meaning: 'Bằng chứng',
                          pos: 'Danh từ',
                        },
                      ]
                ).map((v) => item(v, true))}
              </section>
            )}
          </aside>
        </div>
        <small className="note16">
          Dữ liệu từ <a href="https://github.com/stkhat/langle">Langle</a>,{' '}
          <a href="https://en.wiktionary.org/">Wiktionary</a> và Wikidata, có
          chọn lọc và Việt hóa (
          <a href="https://creativecommons.org/licenses/by-sa/4.0/">
            CC BY-SA 4.0
          </a>
          ). Một số nghĩa do AI hỗ trợ. IPA Anh–Anh từ{' '}
          <a href="https://github.com/open-dict-data/ipa-dict">ipa-dict</a> và{' '}
          <a href="https://github.com/leoboiko/ipacards">ipacards</a> (GPL-3.0).
        </small>
        {adding && entry && (
          <Save
            entry={entry}
            student={student}
            close={(m) => {
              add(false);
              if (m) say(m);
            }}
          />
        )}
        {toast && (
          <div id="notice16" role="status">
            {toast}
          </div>
        )}
      </main>
      <Footer student={student} open={open} />
      {panel &&
        (student && user && !Object.hasOwn(policies, panel) ? (
          <StudentDialog
            key={panel}
            name={panel}
            open={open}
            account={user}
            elapsed={elapsed}
            refresh={refresh}
          />
        ) : (
          <Panel name={panel} open={open} signedIn={!!user} />
        ))}
    </div>
  );
}
