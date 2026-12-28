import { useEffect, useState } from 'react';
import { request } from '../student/client';
import { Exercise, ModePicker } from './practice';
import type { Card } from './study';
import './weak.css';

type Accuracy = { word: string; correct: number; attempts: number };
type Item = Accuracy & { card: Card; percent: number };
const groups = ['Tất cả', 'Dưới 50%', '50% đến dưới 70%'];
export function WeakWords({ cards }: { cards: Card[] }) {
  const [items, setItems] = useState<Item[]>();
  const [error, warn] = useState('');
  const [version, reload] = useState(0);
  const [group, filter] = useState(0);
  const [mode, setMode] = useState(0);
  const [selected, choose] = useState(new Set<string>());
  const [session, start] = useState<Card[]>();
  useEffect(() => {
    let active = true;
    const byWord = new Map(
      cards.map((card) => [card.front.trim().toLowerCase(), card]),
    );
    request<Accuracy[]>('flashcards/practice/accuracy')
      .then((rows) => {
        if (!active) return;
        const words: Item[] = [];
        for (const row of rows) {
          const card = byWord.get(row.word);
          if (!card || row.attempts < 3 || 10 * row.correct >= 7 * row.attempts)
            continue;
          words.push({
            ...row,
            card,
            percent: (100 * row.correct) / row.attempts,
          });
        }
        setItems(words);
        choose(new Set(words.map((w) => w.word)));
      })
      .catch((e) => {
        if (active) warn(e.message);
      });
    return () => {
      active = false;
    };
  }, [cards, version]);
  function refresh() {
    start(undefined);
    setItems(undefined);
    warn('');
    filter(0);
    reload((n) => n + 1);
  }
  if (error)
    return (
      <p role="alert">
        {error} <button onClick={refresh}>Thử lại</button>
      </p>
    );
  if (!items) return <p role="status">Đang tải từ cần luyện lại…</p>;
  if (session)
    return (
      <Exercise
        cards={session}
        pool={cards}
        name="Từ vựng yếu"
        initialMode={mode}
        onReturn={refresh}
      />
    );
  const lists = [
    items,
    items.filter((w) => w.percent < 50),
    items.filter((w) => w.percent >= 50),
  ];
  const visible = lists[group];
  const all = visible.every((w) => selected.has(w.word));
  function toggle(rows: Item[], add: boolean) {
    const next = new Set(selected);
    for (const row of rows) {
      if (add) next.add(row.word);
      else next.delete(row.word);
    }
    choose(next);
  }
  return (
    <div id="review25" className="practice28 weak30">
      <aside>
        <a href="/flashcards/manage">← Flashcard của tôi</a>
        <h2>Độ chính xác</h2>
        <div className="filters">
          {groups.map((label, i) => (
            <button
              key={label}
              aria-pressed={group === i}
              className={group === i ? 'active' : ''}
              onClick={() => filter(i)}
            >
              <span>
                <i
                  className="dot30"
                  style={{ background: ['#019777', '#ee7168', '#f5a332'][i] }}
                />
                {label}
              </span>
              <b>{lists[i].length}</b>
            </button>
          ))}
        </div>
        <h2>Chế độ luyện tập</h2>
        <ModePicker mode={mode} setMode={setMode} />
        <a className="side30" href="/flashcards/stats#practice">
          Xem thống kê →
        </a>
      </aside>
      <section id="session25">
        <div className="meta25 top30">
          <h2>Từ cần luyện lại</h2>
          {!!visible.length && (
            <button className="text30" onClick={() => toggle(visible, !all)}>
              {all ? 'Bỏ chọn nhóm' : 'Chọn cả nhóm'}
            </button>
          )}
        </div>
        {!items.length ? (
          <>
            <p>Chưa có từ nào cần luyện lại theo tiêu chí này.</p>
            <a href="/flashcards/practice">Luyện tập Flashcard →</a>
          </>
        ) : (
          <>
            {!visible.length && <p>Chưa có từ ở mức này.</p>}
            {visible.map((w) => (
              <label
                className={'pick ' + (w.percent < 50 ? 'low' : 'medium')}
                key={w.word}
              >
                <input
                  type="checkbox"
                  checked={selected.has(w.word)}
                  onChange={(e) => toggle([w], e.target.checked)}
                />
                <span>
                  <b>{w.card.front}</b>
                  <span className="meaning30">{w.card.back}</span>
                </span>
                <span className="meter">
                  <span className="count30">
                    Đúng {w.correct}/{w.attempts} lượt
                  </span>
                  <span className="rate">
                    <i style={{ width: w.percent + '%' }} />
                  </span>
                </span>
                <span className="percent">
                  {Math.floor(w.percent * 10) / 10}%
                </span>
              </label>
            ))}
            <div className="meta25 controls30">
              <b aria-live="polite">
                Đã chọn {selected.size} / {items.length} từ
              </b>
              <button
                className="primary"
                disabled={!selected.size}
                onClick={() =>
                  start(
                    items
                      .filter((w) => selected.has(w.word))
                      .map((w) => w.card),
                  )
                }
              >
                Bắt đầu luyện tập →
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
