'use client';
import { useEffect, useState } from 'react';
import { SaleShelf } from './courses/offers';
import { Dashboard } from './student/dashboard';
import type { Account } from './student/client';
import { Header } from './home/header';
import { Banner } from './home/banner';
import { Footer } from './home/footer';
import { Panel } from './home/panel';
import { catalog } from './home/catalog';
import type { Content } from './home/content';
export default function Home({ content }: { content: Content | null }) {
  const [account, setAccount] = useState<Account | null>(null);
  useEffect(() => {
    let active = true;
    fetch('/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const user = await res.json();
        if (active) setAccount(user);
      })
      .catch(() => {
        if (active) setAccount(null);
      });
    return () => {
      active = false;
    };
  }, []);
  function open(name: string) {
    if (name === 'login' || name === 'register') {
      location.assign('/' + name);
      return;
    }
    setPanel(name);
  }
  const [panel, setPanel] = useState(''),
    [filter, setFilter] = useState('Tất cả');

  if (account?.roles.includes('student'))
    return <Dashboard account={account} />;
  function choose(type: string) {
    setFilter(type);
    document.getElementById('courses')?.scrollIntoView();
  }
  return (
    <>
      <Header open={open} user={account} />
      <main>
        {content ? (
          content.areas
            .filter((a) => a.on)
            .map((a) => {
              const slides = content.banners.filter((x) => x.on);
              const href =
                a.url ||
                {
                  book: '/courses',
                  test: '/tests',
                  cards: '/flashcards',
                  bolt: '/register',
                }[a.sym] ||
                '/courses';
              return (
                <div key={a.sym}>
                  {a.sym === 'media' ? (
                    slides.length > 0 && (
                      <Banner open={open} blocked={!!panel} slides={slides} />
                    )
                  ) : a.sym === 'bolt' ? (
                    !account && (
                      <div className="wrap end">
                        <div>
                          <h2>{a.title}</h2>
                          <p>{a.desc}</p>
                        </div>
                        <button
                          className="cta"
                          onClick={() => location.assign(href)}
                        >
                          {a.items || 'Đăng ký học'} →
                        </button>
                      </div>
                    )
                  ) : (
                    <>
                      {a.sym === 'book' && (
                        <div className="wrap">
                          <SaleShelf />
                        </div>
                      )}
                      <section
                        className="wrap section"
                        id={
                          a.sym === 'book'
                            ? 'courses'
                            : a.sym === 'test'
                              ? 'tests'
                              : a.sym
                        }
                      >
                        <div className="line">
                          <h2>{a.title}</h2>
                          <a href={href}>Xem tất cả →</a>
                        </div>
                        {a.desc && <p>{a.desc}</p>}
                        <div className="tiles">
                          {a.items
                            .split(',')
                            .map((t) => t.trim())
                            .filter(Boolean)
                            .map((t, i) => {
                              const target =
                                a.sym === 'grid'
                                  ? ['/courses', '/tests', '/flashcards'][i] ||
                                    href
                                  : href;
                              return (
                                <button
                                  className="tile"
                                  key={i}
                                  style={{ overflowWrap: 'anywhere' }}
                                  onClick={() => location.assign(target)}
                                >
                                  <strong
                                    style={{
                                      width: '62%',
                                      fontSize: 'clamp(17px,1.6vw,23px)',
                                    }}
                                  >
                                    {t}
                                  </strong>
                                  <b>Khám phá →</b>
                                  <img
                                    alt=""
                                    src={
                                      a.sym === 'cards' ||
                                      target === '/flashcards'
                                        ? '/home/flashcard.webp'
                                        : t.includes('TOEIC')
                                          ? '/home/toeic.svg'
                                          : '/home/ielts.svg'
                                    }
                                  />
                                </button>
                              );
                            })}
                        </div>
                      </section>
                    </>
                  )}
                </div>
              );
            })
        ) : (
          <>
            <Banner open={open} blocked={!!panel} />
            <section className="wrap section">
              <div className="line">
                <h2>Bạn muốn học gì hôm nay?</h2>
              </div>
              <div className="tiles">
                <button className="tile" onClick={() => choose('IELTS')}>
                  <strong>IELTS</strong>
                  <small>Luyện cả 4 kỹ năng</small>
                  <b>Khám phá</b>
                  <img alt="" src="/home/ielts.svg" />
                </button>
                <button className="tile" onClick={() => choose('TOEIC')}>
                  <strong>TOEIC</strong>
                  <small>Luyện nghe và đọc</small>
                  <b>Khám phá</b>
                  <img alt="" src="/home/toeic.svg" />
                </button>
                <button
                  className="tile"
                  onClick={() => location.assign('/flashcards')}
                >
                  <strong>Flashcard</strong>
                  <small>Ghi nhớ từ vựng</small>
                  <b>Lật thẻ thử</b>
                  <img alt="" src="/home/flashcard.webp" />
                </button>
              </div>
            </section>
            <div className="wrap">
              <SaleShelf />
            </div>
            <section className="wrap section" id="courses">
              <div className="line">
                <h2>Khám phá khóa học</h2>
                <a href="/courses">Xem tất cả →</a>
              </div>
              <div className="filters">
                {['Tất cả', 'IELTS', 'TOEIC'].map((type) => (
                  <button
                    key={type}
                    className={filter === type ? 'on' : ''}
                    aria-pressed={filter === type}
                    onClick={() => setFilter(type)}
                  >
                    {type}
                  </button>
                ))}
              </div>
              <div id="list">
                {catalog.map(
                  ({ type, title, summary, cover }, i) =>
                    cover &&
                    (filter === 'Tất cả' || filter === type) && (
                      <button
                        key={title}
                        className="course"
                        onClick={() => open(String(i))}
                      >
                        <span className="photo">
                          <img src={cover} alt="" />
                        </span>
                        <span className="caption">
                          <strong>{title}</strong>
                          <small>{summary}</small>
                          <b>Xem khóa học</b>
                        </span>
                      </button>
                    ),
                )}
              </div>
            </section>
            <section className="wrap section" id="tests">
              <div className="line">
                <h2>Thư viện đề thi</h2>
                <a href="/tests">Xem tất cả →</a>
              </div>
              <div id="exam">
                <article className="paper p3">
                  <div className="intro">
                    <small>Nghe &amp; Đọc</small>
                    <h3>TOEIC Mini Test 01</h3>
                    <img src="/home/toeic.svg" alt="" />
                  </div>
                  <div className="facts">
                    <span>
                      <svg
                        aria-hidden="true"
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <rect x="5" y="4" width="14" height="17" rx="2" />
                        <rect
                          x="9"
                          y="2"
                          width="6"
                          height="4"
                          rx="1"
                          fill="white"
                        />
                        <path d="M9 11h6m-6 5h4" />
                      </svg>
                      30 câu
                    </span>
                    <span>
                      <svg
                        aria-hidden="true"
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <circle cx="12" cy="12" r="9" />
                        <path d="M12 7v5l3 2" />
                      </svg>
                      30 phút
                    </span>
                    <button
                      onClick={() => location.assign('/tests')}
                      aria-label="Xem đề TOEIC Mini Test 01"
                    >
                      Xem đề{' '}
                      <svg
                        aria-hidden="true"
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M4 12h16m-6-6 6 6-6 6" />
                      </svg>
                    </button>
                  </div>
                </article>
                <article className="paper p4">
                  <div className="intro">
                    <small>Đọc học thuật</small>
                    <h3>IELTS Academic Reading 01</h3>
                    <img src="/home/ielts.svg" alt="" />
                  </div>
                  <div className="facts">
                    <span>
                      <svg
                        aria-hidden="true"
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <rect x="5" y="4" width="14" height="17" rx="2" />
                        <rect
                          x="9"
                          y="2"
                          width="6"
                          height="4"
                          rx="1"
                          fill="white"
                        />
                        <path d="M9 11h6m-6 5h4" />
                      </svg>
                      40 câu
                    </span>
                    <span>
                      <svg
                        aria-hidden="true"
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <circle cx="12" cy="12" r="9" />
                        <path d="M12 7v5l3 2" />
                      </svg>
                      60 phút
                    </span>
                    <button
                      onClick={() => location.assign('/tests')}
                      aria-label="Xem đề IELTS Academic Reading 01"
                    >
                      Xem đề{' '}
                      <svg
                        aria-hidden="true"
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M4 12h16m-6-6 6 6-6 6" />
                      </svg>
                    </button>
                  </div>
                </article>
              </div>
            </section>
            {!account && (
              <div className="wrap end">
                <div>
                  <h2>Sẵn sàng cho bài học đầu tiên?</h2>
                  <p>Tạo tài khoản để lưu tiến độ học và xem lại câu sai.</p>
                </div>
                <button className="cta" onClick={() => open('register')}>
                  Đăng ký học →
                </button>
              </div>
            )}
          </>
        )}
      </main>
      <Footer open={open} />
      {panel && <Panel signedIn={!!account} name={panel} open={open} />}
    </>
  );
}
