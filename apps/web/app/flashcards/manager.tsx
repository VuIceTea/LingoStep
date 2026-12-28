import { useState, useRef, type FormEvent, type CSSProperties } from 'react';
import { sets, type Library } from './library';
import { CardFields, type Card } from './study';
import { request } from '../student/client';

import './manager.css';

const paths = {
  book: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5Q16 3 12 6v14',
  brief: 'M3 8h18v12H3zM8 8V4h8v4M3 12q9 5 18 0',
  chat: 'M4 5h16v12H9l-5 4zM8 10h8m-8 3h5',
  star: 'M12 3l3 6 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z',
  plane: 'M2 13l8-3L11 3l2-1 1 8 8 3v2l-8-1-1 5 3 2H8l3-2-1-5-8 1Z',
  edit: 'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  move: 'M3 7V4h6l2 3h10v13H3zM7 13h9m-3-3 3 3-3 3',
  sound: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14',
  clock: 'M12 3a9 9 0 1 0 .01 0M12 7v5l3 2',
  check: 'M5 12l4 4L19 6',
  play: 'M6 4l13 8-13 8Z',
  cards: 'M8 5h13v16H8zM5 17H3V2h12M11 10h7m-7 5h4',
  close: 'M6 6l12 12M18 6L6 18',
} as const;
function glyph(k: keyof typeof paths, size = 17) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      stroke="currentColor"
      fill="none"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[k]} />
    </svg>
  );
}
const states = ['Chưa học', 'Đến hạn', 'Đã ôn'];
const colors = [
  ['#22c997', '#00755e'],
  ['#af94ff', '#6841e1'],
  ['#ffb557', '#e06808'],
  ['#ff8ea8', '#da3568'],
  ['#68bbff', '#2372dd'],
];
function badge(i: number) {
  const [a, b] = colors[i % colors.length];
  return (
    <span className="ico24" style={{ '--a': a, '--b': b } as CSSProperties}>
      {glyph((['brief', 'book', 'chat', 'star', 'plane'] as const)[i % 5], 20)}
    </span>
  );
}
type Action =
  'createDeck' | 'editDeck' | 'deleteDeck' | 'add' | 'edit' | 'move' | 'delete';
const titles = {
  createDeck: 'Tạo bộ thẻ',
  editDeck: 'Chỉnh sửa bộ thẻ',
  deleteDeck: 'Xóa bộ thẻ',
  add: 'Thêm thẻ',
  edit: 'Chỉnh sửa thẻ',
  move: 'Chuyển thẻ',
  delete: 'Xóa thẻ',
};
export function Manager({
  library,
  search,
  now,
  refresh,
  study,
}: {
  library: Library;
  search: string;
  now: number;
  refresh: () => Promise<Library>;
  study: (cards: Card[], name: string) => void;
}) {
  const all = sets(library).filter((d) => !d.starter);
  const [id, select] = useState(''),
    [filter, setFilter] = useState(-1),
    [order, sort] = useState(0),
    [page, paginate] = useState(0),
    [mobile, toggle] = useState(false);
  const [action, setAction] = useState<Action>('add'),
    [card, setCard] = useState<Card>(),
    [busy, wait] = useState(false),
    [error, warn] = useState('');
  const [formKey, setFormKey] = useState(0);
  const [stale, setStale] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const term = search.trim().toLocaleLowerCase();
  const matches = (c: Card) =>
    (c.front + ' ' + c.back).toLocaleLowerCase().includes(term);
  const visible = all.filter(
    (d) => d.name.toLocaleLowerCase().includes(term) || d.cards.some(matches),
  );
  const deck = visible.find((d) => d.id === id) ?? visible[0];
  const status = (c: Card) =>
    !c.last_reviewed_at ? 0 : Date.parse(c.due_at) <= now ? 1 : 2;
  const found =
    deck?.cards.filter(
      (c) => deck.name.toLocaleLowerCase().includes(term) || matches(c),
    ) ?? [];
  const rows = found
    .filter((c) => filter === -1 || status(c) === filter)
    .sort((a, b) =>
      order
        ? a.front.localeCompare(b.front, 'en') * (order === 1 ? 1 : -1)
        : (b.created_at ?? '').localeCompare(a.created_at ?? ''),
    );
  const pages = Math.ceil(rows.length / 5),
    current = Math.max(0, Math.min(page, pages - 1));
  function choose(key: string) {
    select(key);
    setFilter(-1);
    paginate(0);
    toggle(false);
  }
  function open(a: Action, c?: Card) {
    setFormKey((n) => n + 1);
    setAction(a);
    setCard(c);
    warn('');
    dialog.current?.showModal();
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    wait(true);
    warn('');
    try {
      let next = deck?.id ?? '';
      if (action === 'createDeck')
        next = (
          await request<{ id: string }>('flashcard-decks', 'POST', fields)
        ).id;
      else if (action === 'editDeck' || action === 'deleteDeck')
        await request(
          'flashcard-decks/' + deck.id,
          action === 'editDeck' ? 'PATCH' : 'DELETE',
          action === 'editDeck' ? fields : undefined,
        );
      else if (action === 'add')
        await request(
          deck.id === 'loose'
            ? 'flashcards'
            : 'flashcard-decks/' + deck.id + '/cards',
          'POST',
          fields,
        );
      else if (action === 'move') {
        next = String(fields.deckId) || 'loose';
        await request('flashcard-decks/cards/' + card!.id + '/deck', 'PATCH', {
          deckId: fields.deckId || null,
        });
      } else
        await request(
          'flashcards/' + card!.id,
          action === 'delete' ? 'DELETE' : 'PATCH',
          action === 'edit' ? fields : undefined,
        );
      dialog.current?.close();
      try {
        await refresh();
        choose(next);
      } catch {
        setStale(true);
      }
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Không thể cập nhật.');
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <div id="manage" inert={stale}>
        <aside>
          <div id="sideTitle" className="flex24 split24">
            <h2>Bộ thẻ của tôi</h2>
            <span id="total24">{all.length}</span>
          </div>
          <button id="mobile24" onClick={() => toggle(!mobile)}>
            Bộ thẻ ({all.length}) ⌄
          </button>
          <button
            id="newdeck"
            className="green24"
            onClick={() => open('createDeck')}
          >
            ＋ Tạo bộ thẻ
          </button>
          <a className="review-link25" href="/flashcards/review">Ôn tất cả thẻ đến hạn →</a>
          <a className="review-link25" href="/flashcards/stats">Thống kê tiến độ →</a>
          <a className="review-link25" href="/flashcards/practice">Luyện tập tất cả thẻ →</a>
          <a className="review-link25" href="/flashcards/weak">Luyện tập từ vựng yếu →</a>
          <a className="review-link25" href="/flashcards/goal">Mục tiêu hằng ngày →</a>
          <a className="review-link25" href="/flashcards/achievements">Thành tích và huy hiệu →</a>
          <a className="review-link25" href="/flashcards/leaderboard">Bảng xếp hạng XP →</a>
          <div id="decks" className={mobile ? 'show24' : ''}>
            {visible.map((d, i) => (
              <button
                key={d.id}
                className={deck.id === d.id ? 'on24' : ''}
                onClick={() => choose(d.id)}
              >
                {badge(i)}
                <span>
                  {d.name}
                  <small>
                    {d.cards.length} thẻ ·{' '}
                    {d.cards.filter((c) => status(c) === 1).length} đến hạn
                  </small>
                </span>
              </button>
            ))}
          </div>
        </aside>
        <section style={{ minWidth: 0 }}>
          {deck ? (
            <>
              <div id="desk" className="flex24 split24 wrap24">
                <div className="flex24">
                  {badge(visible.indexOf(deck))}
                  <div>
                    <h2>{deck.name}</h2>
                    <p>
                      {deck.cards.length} thẻ ·{' '}
                      {deck.cards.filter((c) => status(c) === 1).length} thẻ đến
                      hạn ôn
                    </p>
                  </div>
                </div>
                <div className="flex24 actions24">
                  {deck.id !== 'loose' && (
                    <>
                      <button
                        className="circle24"
                        title="Sửa bộ thẻ"
                        onClick={() => open('editDeck')}
                      >
                        {glyph('edit')}
                      </button>
                      <button
                        className="circle24 danger24"
                        title="Xóa bộ thẻ"
                        onClick={() => open('deleteDeck')}
                      >
                        {glyph('trash')}
                      </button>
                    </>
                  )}
                  {!!deck.cards.length && (
                    <button
                      className="light24"
                      onClick={() => location.assign('/flashcards/review?deck=' + encodeURIComponent(deck.id))}
                    >
                      {glyph('play')} Ôn tập
                    </button>
                  )}
                  {!!deck.cards.length && (
                    <button className="light24" onClick={() => location.assign('/flashcards/practice?deck=' + encodeURIComponent(deck.id))}>
                      {glyph('cards')} Luyện tập
                    </button>
                  )}
                  <button className="green24" onClick={() => open('add')}>
                    ＋ Thêm thẻ
                  </button>
                </div>
              </div>
              <div className="flex24 split24 toolbar24">
                <div id="filters24">
                  {[-1, 1, 0, 2].map((i) => (
                    <button
                      key={i}
                      className={filter === i ? 'selected24' : ''}
                      onClick={() => {
                        setFilter(i);
                        paginate(0);
                      }}
                    >
                      {states[i] ?? 'Tất cả'}{' '}
                      <span>
                        {found.filter((c) => i < 0 || status(c) === i).length}
                      </span>
                    </button>
                  ))}
                </div>
                <select
                  aria-label="Sắp xếp"
                  value={order}
                  onChange={(e) => {
                    sort(+e.target.value);
                    paginate(0);
                  }}
                >
                  {['Mới nhất', 'Từ A đến Z', 'Từ Z đến A'].map((v, i) => (
                    <option key={v} value={i}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div id="words24">
                {rows.slice(current * 5, current * 5 + 5).map((c) => (
                  <div key={c.id} className="word24">
                    <div>
                      <div className="flex24">
                        <button
                          className="term24"
                          onClick={() => study([c], deck.name)}
                        >
                          {c.front}
                        </button>
                        <button
                          className="sound24"
                          title="Nghe phát âm"
                          onClick={() => {
                            if (window.speechSynthesis) {
                              const u = new SpeechSynthesisUtterance(c.front);
                              u.lang = 'en-US';
                              speechSynthesis.cancel();
                              speechSynthesis.speak(u);
                            }
                          }}
                        >
                          {glyph('sound')}
                        </button>
                      </div>
                      <small className="ipa24">
                        {c.phonetic}{' '}
                        {c.part_of_speech && (
                          <span className="pos24">{c.part_of_speech}</span>
                        )}
                      </small>
                    </div>
                    <div className="meaning24">
                      {c.back}
                      <small>{c.example}</small>
                    </div>
                    <span className={'tag24 s' + status(c)}>
                      {glyph(
                        (['cards', 'clock', 'check'] as const)[status(c)],
                        14,
                      )}
                      {states[status(c)]}
                    </span>
                    <div className="flex24 actions24">
                      {(['edit', 'move', 'delete'] as const).map((a, i) => (
                        <button
                          key={a}
                          aria-label={titles[a]}
                          title={titles[a]}
                          className={'circle24 ' + (i === 2 ? 'danger24' : '')}
                          onClick={() => open(a, c)}
                        >
                          {glyph(i === 2 ? 'trash' : i === 0 ? 'edit' : 'move')}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                {!rows.length && (
                  <p className="empty24">Không có thẻ trong mục này.</p>
                )}
              </div>
              <div id="pages24">
                {pages > 1 &&
                  Array.from({ length: pages }, (_, i) => (
                    <button
                      key={i}
                      className={current === i ? 'active24' : ''}
                      onClick={() => paginate(i)}
                    >
                      {i + 1}
                    </button>
                  ))}
              </div>
            </>
          ) : (
            <div id="desk">
              {term
                ? 'Không tìm thấy bộ thẻ phù hợp.'
                : 'Tạo bộ thẻ đầu tiên để bắt đầu.'}
            </div>
          )}
        </section>
      </div>
      {stale && (
        <p role="alert">
          Đã lưu.{' '}
          <button onClick={() => location.reload()}>Tải lại danh sách</button>
        </p>
      )}
      <dialog
        id="modal24"
        ref={dialog}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <h2>{titles[action]}</h2>
        <form
          key={formKey + action + (card?.id ?? '') + (deck?.id ?? '')}
          onSubmit={submit}
        >
          {action === 'createDeck' || action === 'editDeck' ? (
            <>
              <label>
                Tên bộ thẻ
                <input
                  name="name"
                  required
                  maxLength={150}
                  defaultValue={action === 'editDeck' ? deck?.name : ''}
                />
              </label>
              <label>
                Mô tả
                <textarea
                  name="description"
                  maxLength={2000}
                  defaultValue={
                    action === 'editDeck' ? (deck?.description ?? '') : ''
                  }
                />
              </label>
            </>
          ) : action === 'add' || action === 'edit' ? (
            <CardFields card={card} />
          ) : action === 'move' ? (
            deck?.id === 'loose' && all.length === 1 ? (
              <p>Hãy tạo bộ thẻ trước khi chuyển.</p>
            ) : (
              <label>
                Bộ thẻ đích
                <select name="deckId">
                  {all
                    .filter((d) => d.id !== deck?.id && d.id !== 'loose')
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  {deck?.id !== 'loose' && (
                    <option value="">Thẻ chưa phân bộ</option>
                  )}
                </select>
              </label>
            )
          ) : (
            <p>
              {action === 'deleteDeck'
                ? 'Xóa bộ “' +
                  deck?.name +
                  '”? Các thẻ sẽ chuyển vào mục Thẻ chưa phân bộ.'
                : 'Bạn muốn xóa thẻ “' + card?.front + '”?'}
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="flex24 end24">
            <button
              type="button"
              disabled={busy}
              className="light24"
              onClick={() => dialog.current?.close()}
            >
              Hủy
            </button>
            <button
              disabled={
                busy ||
                (action === 'move' && deck?.id === 'loose' && all.length === 1)
              }
              className={action.startsWith('delete') ? 'red24' : 'green24'}
            >
              {busy ? 'Đang lưu…' : titles[action]}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
