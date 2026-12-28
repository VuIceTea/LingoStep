import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Medal, info, type Badge } from './medal';
import type { News } from '../student/client';
import './celebration.css';

export function Celebration({ news }: { news?: News }) {
  const [queue, update] = useState<(Badge['code'] | number | { xp: number })[]>([]);
  const seen = useRef(new Set<string>());
  const ready = useRef(false);
  const current = queue[0];
  function collect(codes: string[]) {
    const fresh = codes.filter((code): code is Badge['code'] => {
      if (!Object.hasOwn(info, code) || seen.current.has(code)) return false;
      seen.current.add(code);
      return true;
    });
    if (fresh.length) update((old) => [...old, ...fresh]);
  }
  useEffect(() => {
    function received(e: Event) {
      collect((e as CustomEvent<string[]>).detail);
    }
    function promote(e: Event) {
      const level = (e as CustomEvent<number>).detail;
      update((old) => [...old, level]);
    }
    function reward(e: Event) {
      const xp = (e as CustomEvent<number>).detail;
      update((old) => [...old, { xp }]);
    }
    window.addEventListener('quest-xp', reward);
    window.addEventListener('level-up', promote);
    window.addEventListener('badges-unlocked', received);
    return () => {
      window.removeEventListener('quest-xp', reward);
      window.removeEventListener('level-up', promote);
      window.removeEventListener('badges-unlocked', received);
    };
  }, []);
  useEffect(() => {
    if (!news) return;
    const codes = news.items.flatMap((n) =>
      n.type === 'flashcard_badge' && n.data?.code ? [n.data.code] : [],
    );
    if (ready.current) collect(codes.reverse());
    else ready.current = true;
    for (const code of codes) seen.current.add(code);
  }, [news]);
  function dismiss() {
    update((old) => old.slice(1));
  }
  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(dismiss, 6000);
    return () => clearTimeout(timer);
  }, [current]);
  if (!current) return null;
  const host = document.querySelector('dialog[open]') ?? document.body;
  return createPortal(
    <div className="celebrate34" key={typeof current === 'object' ? 'quest' + current.xp : current} role="status">
      <div className="burst34" aria-hidden="true">
        {Array.from({ length: 16 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 37) % 97) + '%',
              background: ['#fdbc54', '#00a57e', '#9a78f0', '#fb7e87'][i % 4],
              animationDelay: (i % 5) * 0.09 + 's',
            }}
          />
        ))}
      </div>
      {typeof current === 'object' ? <>
        <span className="level-icon">+{current.xp} XP</span>
        <div>
          <small>Hoàn thành nhiệm vụ!</small>
          <strong>Đã cộng {current.xp} XP</strong>
          <a href="/flashcards/leaderboard#quests">Xem nhiệm vụ →</a>
        </div>
      </> : typeof current === 'number' ? <>
        <span className="level-icon">Cấp {current}</span>
        <div>
          <small>Chúc mừng bạn!</small>
          <strong>Bạn đã lên cấp {current}</strong>
          <a href="/flashcards/leaderboard">Xem tiến trình XP →</a>
        </div>
      </> : <>
      <Medal code={current} />
      <div>
        <small>Chúc mừng! Bạn đã mở khóa</small>
        <strong>{info[current].title}</strong>
        <a href="/flashcards/achievements">Xem bộ sưu tập →</a>
      </div>
      </>}
      <button
        type="button"
        onClick={dismiss}
        aria-label="Đóng thông báo"
      >
        ×
      </button>
    </div>,
    host,
  );
}
