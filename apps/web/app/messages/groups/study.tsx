import { useRef, useState } from 'react';
import { request } from '../../student/client';
import './study.css';
const names = {
  poll: 'Bình chọn',
  event: 'Lịch học',
  course: 'Khóa học',
  test: 'Đề thi',
  deck: 'Flashcard',
};
type Resources = Record<
  'course' | 'test' | 'deck',
  { id: string; title: string }[]
>;
type Card = {
  front: string;
  back: string;
  phonetic?: string;
  part_of_speech?: string;
  example?: string;
};
export type Activity = {
  kind: keyof typeof names;
  start: string | null;
  path: string | null;
  options: { text: string; count: number }[];
  choice: number | null;
  reminder: string | null;
  sent: boolean;
};
function update(path: string, id: string) {
  window.dispatchEvent(
    new CustomEvent('groups-changed', {
      detail: { group: path.split('/').pop(), message: id },
    }),
  );
}
export function StudyTools({ path }: { path: string }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [kind, choose] = useState<keyof typeof names>('poll'),
    [size, count] = useState(2),
    [busy, set] = useState(false),
    [error, fail] = useState(''),
    [items, load] = useState<Resources>(),
    [q, search] = useState('');
  function open(k: keyof typeof names) {
    choose(k);
    fail('');
    search('');
    count(2);
    modal.current?.showModal();
    if (k !== 'poll' && k !== 'event') {
      load(undefined);
      void request<Resources>(path + '/resources')
        .then(load)
        .catch(() => fail('Không thể tải danh sách.'));
    }
  }
  async function send(study: unknown) {
    if (busy) return;
    set(true);
    fail('');
    try {
      const r = await request<{ id: string }>(path, 'PUT', {
        action: 'study',
        study,
      });
      modal.current?.close();
      update(path, r.id);
    } catch {
      fail('Chưa gửi được. Hãy kiểm tra nội dung và quyền truy cập.');
    } finally {
      set(false);
    }
  }
  return (
    <div className="tools59">
      <button onClick={() => open('poll')}>Bình chọn</button>
      <button onClick={() => open('event')}>Lên lịch</button>
      <button onClick={() => open('course')}>Chia sẻ</button>
      <dialog
        className="compose59"
        ref={modal}
        onClose={() => modal.current?.querySelector('form')?.reset()}
      >
        <div className="chatRow">
          <h3>
            {kind === 'poll'
              ? 'Tạo bình chọn'
              : kind === 'event'
                ? 'Lên lịch học chung'
                : 'Chia sẻ tài liệu học tập'}
          </h3>
          <button aria-label="Đóng" onClick={() => modal.current?.close()}>
            ×
          </button>
        </div>
        {kind === 'poll' || kind === 'event' ? (
          <form
            key={kind}
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget),
                title = String(data.get('title')).trim();
              if (!title) return fail('Nhập tiêu đề.');
              if (kind === 'poll') {
                const choices = data
                  .getAll('option')
                  .map((v) => String(v).trim());
                if (
                  choices.some((v) => !v) ||
                  new Set(choices.map((v) => v.toLowerCase())).size !==
                    choices.length
                )
                  return fail('Các lựa chọn phải có nội dung và khác nhau.');
                void send({ kind, title, choices });
              } else {
                const start = new Date(String(data.get('start')));
                if (!(start.getTime() > Date.now()))
                  return fail('Chọn thời gian trong tương lai.');
                void send({ kind, title, start: start.toISOString() });
              }
            }}
          >
            <input
              name="title"
              required
              maxLength={180}
              placeholder={kind === 'poll' ? 'Câu hỏi' : 'Chủ đề và nơi học'}
            />
            {kind === 'poll' ? (
              <>
                {Array.from({ length: size }, (_, i) => (
                  <input
                    required
                    maxLength={100}
                    key={i}
                    name="option"
                    placeholder={'Lựa chọn ' + (i + 1)}
                  />
                ))}
                <div>
                  {size < 8 && (
                    <button type="button" onClick={() => count(size + 1)}>
                      + Lựa chọn
                    </button>
                  )}{' '}
                  {size > 2 && (
                    <button type="button" onClick={() => count(size - 1)}>
                      Bớt lựa chọn
                    </button>
                  )}
                </div>
              </>
            ) : (
              <label>
                Giờ bắt đầu · {Intl.DateTimeFormat().resolvedOptions().timeZone}
                <input type="datetime-local" required name="start" />
              </label>
            )}
            <button disabled={busy} className="green">
              Gửi vào nhóm
            </button>
          </form>
        ) : (
          <>
            <div className="tools59">
              {(['course', 'test', 'deck'] as const).map((k) => (
                <button
                  key={k}
                  className={kind === k ? 'green' : ''}
                  onClick={() => {
                    choose(k);
                    search('');
                  }}
                >
                  {names[k]}
                </button>
              ))}
            </div>
            <input
              type="search"
              placeholder="Tìm theo tên"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            {kind === 'deck' && (
              <small>
                Thành viên sẽ xem được bản sao toàn bộ thẻ và ví dụ trong bộ đã
                chọn.
              </small>
            )}
            {!items && !error
              ? 'Đang tải…'
              : items && (
                  <div className="pick59">
                    {items[kind]
                      .filter((i) =>
                        i.title.toLowerCase().includes(q.trim().toLowerCase()),
                      )
                      .map((i) => (
                        <button
                          key={i.id}
                          disabled={busy}
                          onClick={() => {
                            if (confirm('Chia sẻ “' + i.title + '” với nhóm?'))
                              void send({ kind, resource: i.id });
                          }}
                        >
                          {i.title} ↗
                        </button>
                      ))}
                  </div>
                )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </dialog>
    </div>
  );
}
export function StudyCard({
  path,
  title,
  id,
  study: s,
  muted,
}: {
  path: string;
  title: string;
  id: string;
  study: Activity;
  muted: boolean;
}) {
  const [error, fail] = useState(''),
    [busy, set] = useState(false),
    [cards, load] = useState<Card[]>([]),
    [index, move] = useState(0),
    [back, flip] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const total = s.options.reduce((n, o) => n + o.count, 0),
    card = cards[index];
  async function act(body: object) {
    set(true);
    fail('');
    try {
      await request(path, 'PUT', { ...body, id });
      update(path, id);
    } catch {
      fail('Không cập nhật được. Kiểm tra lại thời gian hoặc tải lại nhóm.');
    } finally {
      set(false);
    }
  }
  return (
    <div className="study59">
      <small>{names[s.kind]}</small>
      <strong>{title}</strong>
      {s.kind === 'poll' && (
        <>
          {s.options.map((o, i) => (
            <button
              key={i}
              disabled={busy}
              aria-pressed={s.choice === i}
              onClick={() =>
                act({ action: 'vote', choice: s.choice === i ? null : i })
              }
            >
              {s.choice === i ? '✓ ' : ''}
              {o.text} · {o.count} (
              {total ? Math.round((100 * o.count) / total) : 0}%)
            </button>
          ))}
          <small>{total} lượt chọn · Chọn lại để rút phiếu</small>
        </>
      )}
      {s.start && (
        <>
          <time>{new Date(s.start).toLocaleString('vi-VN')}</time>
          {s.sent ? (
            'Đã gửi lời nhắc'
          ) : Date.parse(s.start) <= Date.now() ? (
            'Đã đến giờ học'
          ) : (
            <>
              <label>
                Nhắc tôi
                <select
                  disabled={busy}
                  value={
                    s.reminder
                      ? String(
                          (Date.parse(s.start) - Date.parse(s.reminder)) /
                            60000,
                        )
                      : ''
                  }
                  onChange={(e) =>
                    act({
                      action: 'remind',
                      minutes:
                        e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
                >
                  <option value="">Không nhắc</option>
                  {[0, 5, 15, 30, 60].map((n) => (
                    <option
                      key={n}
                      disabled={Date.parse(s.start!) - 60000 * n <= Date.now()}
                      value={n}
                    >
                      {n ? 'Trước ' + n + ' phút' : 'Đúng giờ'}
                    </option>
                  ))}
                </select>
              </label>
              {muted && <small>Hãy bật thông báo nhóm để nhận lời nhắc.</small>}
            </>
          )}
        </>
      )}
      {s.path && <a href={s.path}>Mở {names[s.kind].toLowerCase()} →</a>}
      {s.kind === 'deck' && (
        <>
          <button
            disabled={busy}
            onClick={async () => {
              set(true);
              fail('');
              try {
                const r = await request<{ cards: Card[] }>(
                  path + '/decks/' + id,
                );
                load(r.cards);
                move(0);
                flip(false);
                dialog.current?.showModal();
              } catch {
                fail('Không thể mở bộ thẻ.');
              } finally {
                set(false);
              }
            }}
          >
            Xem bộ thẻ
          </button>
          <dialog ref={dialog} className="cards59">
            <div className="chatRow">
              {index + 1} / {cards.length}
              <button onClick={() => dialog.current?.close()}>Đóng</button>
            </div>
            {card && (
              <button className="flip59" onClick={() => flip(!back)}>
                <strong>{back ? card.back : card.front}</strong>
                <small>
                  {back
                    ? card.example
                    : [card.phonetic, card.part_of_speech]
                        .filter(Boolean)
                        .join(' · ')}
                </small>
                Chạm để lật
              </button>
            )}
            <div className="chatRow">
              <button
                disabled={!index}
                onClick={() => {
                  move(index - 1);
                  flip(false);
                }}
              >
                Trước
              </button>
              <button
                disabled={index + 1 >= cards.length}
                onClick={() => {
                  move(index + 1);
                  flip(false);
                }}
              >
                Tiếp
              </button>
            </div>
          </dialog>
        </>
      )}
      {error && <small role="alert">{error}</small>}
    </div>
  );
}
