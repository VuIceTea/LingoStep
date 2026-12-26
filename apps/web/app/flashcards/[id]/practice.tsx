import { useState } from 'react';
import type { Card } from '../study';

function shuffle<T>(values: T[]) {
  const list = [...values];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
const normalize = (s: string) =>
  s
    .trim()
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .replace(/[’‘]/g, "'")
    .toLowerCase();

export function Practice({
  cards,
  write,
  start,
}: {
  cards: Card[];
  write: boolean;
  start: number;
}) {
  const [order] = useState(() => [
    ...cards.slice(start),
    ...cards.slice(0, start),
  ]);
  const [index, next] = useState(0),
    [answer, set] = useState<string>(),
    [wrong, miss] = useState<Card[]>([]);
  const c = order[index];
  const [choices] = useState(() => {
    if (write) return [];
    const meanings = [...new Set(cards.map((item) => item.back))];
    return order.map((item) => {
      const other = meanings.filter((m) => m !== item.back);
      const picks = new Set<string>();
      while (picks.size < Math.min(3, other.length))
        picks.add(other[Math.floor(Math.random() * other.length)]);
      return shuffle([item.back, ...picks]);
    });
  });
  if (!c)
    return (
      <>
        <div className="prompt15">
          <b>
            {order.length - wrong.length} / {order.length} câu đúng
          </b>
          Hoàn thành lượt luyện tập
        </div>
        {wrong.length > 0 && (
          <>
            <h3>Từ cần xem lại</h3>
            {wrong.map((item) => (
              <p key={item.id}>
                {item.front} — {item.back}
              </p>
            ))}
          </>
        )}
        <button
          className="primary15"
          onClick={() => {
            next(0);
            miss([]);
          }}
        >
          Luyện lại
        </button>
      </>
    );
  const correct = write ? c.front : c.back;
  const ok = answer !== undefined && normalize(correct) === normalize(answer);
  function check(v: string) {
    if (!v.trim() || answer !== undefined) return;
    set(v);
    if (normalize(v) !== normalize(correct)) miss((prev) => [...prev, c]);
  }
  return (
    <div key={index}>
      <small>
        Câu {index + 1}/{order.length} · Tự kiểm tra, không đổi lịch ôn
      </small>
      <div className="prompt15">
        <b>{write ? c.back : c.front}</b>
        {write ? c.part_of_speech : c.phonetic}
      </div>
      {write ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            check(String(new FormData(e.currentTarget).get('word') || ''));
          }}
        >
          <input
            name="word"
            aria-label="Từ tiếng Anh"
            placeholder="Nhập từ tiếng Anh"
            autoComplete="off"
            autoCapitalize="off"
            required
            spellCheck={false}
            disabled={answer !== undefined}
          />
          {answer === undefined && (
            <button className="primary15">Kiểm tra</button>
          )}
        </form>
      ) : (
        choices[index].map((v) => (
          <button
            className={
              'answer15 ' +
              (answer === undefined
                ? ''
                : v === correct
                  ? 'ok15'
                  : v === answer
                    ? 'bad15'
                    : '')
            }
            key={v}
            disabled={answer !== undefined}
            onClick={() => check(v)}
          >
            {v}
          </button>
        ))
      )}
      {answer !== undefined && (
        <>
          <p role="status" style={{ color: ok ? '#008567' : '#ae4220' }}>
            {ok ? 'Chính xác!' : 'Đáp án đúng'} · {c.front} — {c.back}
          </p>
          <small>{c.example}</small>
          <div>
            <button
              className="primary15"
              onClick={() => {
                set(undefined);
                next(index + 1);
              }}
            >
              {index + 1 === order.length ? 'Xem kết quả' : 'Tiếp tục →'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
