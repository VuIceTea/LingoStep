import { useEffect, useRef, useState } from 'react';
import { request } from '../student/client';
import {
  sets,
  type Library,
  type Deck,
  type Set14,
} from '../flashcards/library';
import { icon } from '../tests/icons';
export type Brief = { word: string; meaning: string; pos: string };
export type Entry = {
  word: string;
  uk: string;
  us: string;
  senses: {
    meaning: string;
    pos: string;
    gloss: string;
    example: string;
    translation: string;
  }[];
  related: string[];
  family: Brief[];
  more: Brief[];
  phrases: string[];
};
export function Save({
  entry,
  close,
  student,
}: {
  entry: Entry;
  close: (msg?: string) => void;
  student: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [rows, set] = useState<Set14[]>(),
    [chosen, choose] = useState(''),
    [index, pick] = useState(0),
    [busy, wait] = useState(false),
    [error, fail] = useState('');
  const sense = entry.senses[index];
  useEffect(() => {
    ref.current?.showModal();
    if (!student) return;
    let live = true;
    request<Library>('flashcard-decks/library')
      .then((data) => {
        if (!live) return;
        const list = sets(data).filter((d) => d.id !== 'loose');
        set(list);
        choose(list[0]?.id || 'new');
      })
      .catch((e) => {
        if (live) fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [student]);
  const selected = rows?.find((d) => d.id === chosen);
  const duplicate = selected?.cards.some(
    (c) => c.front.toLowerCase() === entry.word && c.back === sense.meaning,
  );
  async function save(name: string) {
    if (busy || duplicate) return;
    wait(true);
    fail('');
    const card = {
      front: entry.word,
      back: sense.meaning,
      part_of_speech: sense.pos,
      phonetic: entry.uk || entry.us || null,
      example: sense.example || null,
    };
    try {
      if (chosen === 'new') {
        if (!name) throw Error('Hãy đặt tên bộ thẻ.');
        await request('flashcard-decks', 'POST', { name, firstCard: card });
      } else if (selected) {
        const deck = selected.starter
          ? await request<Deck>(
              'flashcard-decks/starter/' + selected.template,
              'POST',
              {},
            )
          : selected;
        await request('flashcard-decks/' + deck.id + '/cards', 'POST', card);
      }
      close('Đã thêm “' + entry.word + '” vào ' + (selected?.name || name));
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Không lưu được thẻ.');
      wait(false);
    }
  }
  return (
    <dialog
      id="dialog16"
      ref={ref}
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
      onClose={() => close()}
    >
      <div className="row16">
        <h2>Thêm vào Flashcard</h2>
        <button
          className="round16"
          disabled={busy}
          aria-label="Đóng"
          onClick={() => close()}
        >
          {icon('close')}
        </button>
      </div>
      <p>
        <b>{entry.word}</b> · {sense.pos} {entry.uk || entry.us}
        <small>{sense.meaning}</small>
      </p>
      {!student ? (
        <a className="btn16" href="/login">
          Đăng nhập tài khoản học viên
        </a>
      ) : rows ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save(
              String(new FormData(e.currentTarget).get('name') || '').trim(),
            );
          }}
        >
          {entry.senses.length > 1 && (
            <select
              aria-label="Chọn nghĩa"
              value={index}
              onChange={(e) => pick(+e.target.value)}
            >
              {entry.senses.map((s, i) => (
                <option value={i} key={i}>
                  {s.pos} · {s.meaning}
                </option>
              ))}
            </select>
          )}
          <b>Chọn bộ thẻ</b>
          <div className="decklist16">
            {rows.map((d) => (
              <label className="deck16" key={d.id}>
                <input
                  name="deck"
                  type="radio"
                  checked={chosen === d.id}
                  onChange={() => choose(d.id)}
                />
                {d.name}
                {d.starter && <small>Bộ khởi đầu</small>}
              </label>
            ))}
          </div>
          <label className="deck16">
            <input
              name="deck"
              type="radio"
              checked={chosen === 'new'}
              onChange={() => choose('new')}
            />
            Tạo bộ thẻ mới
          </label>
          {chosen === 'new' && (
            <input
              name="name"
              placeholder="Tên bộ thẻ"
              required
              maxLength={150}
            />
          )}
          {selected?.starter && (
            <small>
              Bộ khởi đầu và các từ có sẵn sẽ được thêm vào thư viện của bạn.
            </small>
          )}
          <button className="btn16" disabled={busy || duplicate}>
            {duplicate
              ? 'Từ này đã có trong bộ thẻ'
              : busy
                ? 'Đang lưu…'
                : 'Thêm thẻ'}
          </button>
        </form>
      ) : (
        !error && 'Đang tải bộ thẻ…'
      )}
      {error && <p role="alert">{error}</p>}
    </dialog>
  );
}
