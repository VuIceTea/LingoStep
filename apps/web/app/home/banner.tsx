import { useState, useEffect, useRef } from 'react';
import type { OpenPanel } from './catalog';
import { palette, type Slide } from './content';
const defaults = ['Tổng quan', 'IELTS', 'TOEIC'];
export function Banner({
  open,
  blocked,
  slides,
}: {
  open: OpenPanel;
  blocked: boolean;
  slides?: Slide[];
}) {
  const labels = slides?.map((x) => x.name) ?? defaults;
  const [index, setIndex] = useState(0),
    [paused, setPaused] = useState(false),
    [visible, setVisible] = useState(true),
    [focused, setFocused] = useState(false);
  const slider = useRef<HTMLDivElement>(null),
    start = useRef<React.Touch | null>(null);
  useEffect(() => {
    const el = slider.current!;
    function update() {
      setVisible(!document.hidden && el.getBoundingClientRect().bottom > 0);
    }
    const observer = new IntersectionObserver(update);
    observer.observe(el);
    document.addEventListener('visibilitychange', update);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  useEffect(() => {
    if (paused || blocked || !visible || focused) return;
    const timer = setTimeout(() => setIndex((index + 1) % labels.length), 4500);
    return () => clearTimeout(timer);
  }, [index, paused, blocked, visible, focused, labels.length]);
  function step(offset: number) {
    setIndex((index + offset + labels.length) % labels.length);
  }
  return (
    <div
      className="slider"
      ref={slider}
      tabIndex={0}
      role="region"
      aria-label="Khóa học nổi bật. Nhấn phím cách để dừng hoặc tiếp tục."
      onFocus={(e) => setFocused(!!e.target.closest('.copy'))}
      onBlur={() => setFocused(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          step(e.key === 'ArrowLeft' ? -1 : 1);
        } else if (e.key === ' ' && e.target === e.currentTarget) {
          e.preventDefault();
          setPaused(!paused);
        }
      }}
      onTouchStart={(e) => {
        start.current = e.touches[0];
        setFocused(true);
      }}
      onTouchCancel={() => setFocused(false)}
      onTouchEnd={(e) => {
        setFocused(false);
        if (!start.current) return;
        const dx = e.changedTouches[0].clientX - start.current.clientX,
          dy = e.changedTouches[0].clientY - start.current.clientY;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy))
          step(dx < 0 ? 1 : -1);
        start.current = null;
      }}
    >
      <div
        className="belt"
        style={{ transform: 'translateX(-' + index * 100 + '%)' }}
      >
        {slides ? (
          slides.map((x, i) => {
            const [sky, accent] = palette(x.img);
            return (
              <section
                className="hero"
                key={i}
                inert={index !== i}
                style={
                  { '--sky': sky, '--accent': accent } as React.CSSProperties
                }
              >
                <img className="scene" src={x.img} alt="" />
                <div className="wrap">
                  <div className="copy" style={{ overflowWrap: 'anywhere' }}>
                    <div className="eyebrow">✦　{x.tag}</div>
                    <h1>
                      {x.title}
                      <br />
                      <em>{x.accent}</em>
                    </h1>
                    <p>{x.desc}</p>
                    <div className="buttons">
                      <button
                        className="cta"
                        onClick={() => location.assign(x.url)}
                      >
                        {x.cta}　→
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            );
          })
        ) : (
          <>
            <section
              className="hero"
              inert={index !== 0}
              style={{ '--sky': '#e6f7ec' } as React.CSSProperties}
            >
              <img className="scene" src="/home/campus.webp" alt="" />
              <div className="wrap">
                <div className="copy">
                  <div className="eyebrow">
                    <svg viewBox="0 0 26 26">
                      <path
                        fill="#ffad16"
                        d="M10 3Q11 13 20 14Q11 15 10 25Q9 15 0 14Q9 13 10 3"
                      />
                      <path
                        fill="#089570"
                        d="M21 0Q21 5 26 6Q21 7 21 12Q20 7 15 6Q20 5 21 0"
                      />
                    </svg>
                    Học tiếng Anh cùng LingoStep
                  </div>
                  <h1>
                    Học từng chút,
                    <br />
                    <em>
                      tiến thật xa.
                      <svg viewBox="0 0 350 18" preserveAspectRatio="none">
                        <path
                          d="M3 14 Q150 -5 345 12 Q320 10 295 16 Q170 6 3 18Z"
                          fill="#ffbf36"
                        />
                      </svg>
                    </em>
                  </h1>
                  <p>
                    Luyện thi IELTS, TOEIC và ôn từ vựng mỗi ngày.
                    <br />
                    Chọn bài học phù hợp với mục tiêu của bạn.
                  </p>
                  <div className="buttons">
                    <a className="cta" href="/courses">
                      Khám phá khóa học{' '}
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M3 12h17m-7-7 7 7-7 7" />
                      </svg>
                    </a>
                    <a className="cta outline" href="#tests">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <circle cx="12" cy="12" r="9" />
                        <path
                          fill="currentColor"
                          stroke="none"
                          d="M10 7.7v8.6l6-4.3z"
                        />
                      </svg>
                      Thi thử ngay
                    </a>
                  </div>
                </div>
              </div>
            </section>
            <section
              className="hero alt"
              inert={index !== 1}
              style={
                {
                  '--sky': '#f2e6ff',
                  '--accent': '#6843a9',
                  '--ink': '#362556',
                } as React.CSSProperties
              }
            >
              <img className="scene" src="/home/writing.webp" alt="" />
              <div className="wrap">
                <div className="copy">
                  <div className="eyebrow">✦　IELTS Writing Task 2</div>
                  <h1>
                    Viết có ý,
                    <br />
                    <em>lập luận rõ.</em>
                  </h1>
                  <p>
                    Tập phân tích đề, lập dàn ý và viết từng đoạn cho IELTS
                    Writing Task 2.
                  </p>
                  <div className="buttons">
                    <button className="cta" onClick={() => open('2')}>
                      Học IELTS　→
                    </button>
                    <button className="cta outline" onClick={() => open('4')}>
                      Xem đề IELTS
                    </button>
                  </div>
                </div>
              </div>
            </section>
            <section
              className="hero alt"
              inert={index !== 2}
              style={
                {
                  '--sky': '#fff1d2',
                  '--accent': '#a34214',
                  '--ink': '#53290e',
                } as React.CSSProperties
              }
            >
              <img className="scene" src="/home/office.webp" alt="" />
              <div className="wrap">
                <div className="copy">
                  <div className="eyebrow">✦　TOEIC Listening & Reading</div>
                  <h1>
                    Nghe rõ hơn,
                    <br />
                    <em>đọc tự tin hơn.</em>
                  </h1>
                  <p>
                    Luyện nghe hội thoại và đọc email qua các tình huống nơi làm
                    việc.
                  </p>
                  <div className="buttons">
                    <button className="cta" onClick={() => open('1')}>
                      Luyện TOEIC　→
                    </button>
                    <button className="cta outline" onClick={() => open('3')}>
                      Xem đề TOEIC
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </div>
      <div className="controls">
        {labels.map((label, i) => (
          <button
            key={i}
            className="dot"
            aria-label={label}
            aria-current={i === index}
            onClick={() => setIndex(i)}
          />
        ))}
      </div>
    </div>
  );
}
