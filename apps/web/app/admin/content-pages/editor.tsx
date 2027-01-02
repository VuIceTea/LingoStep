'use client';
import { useState, useEffect, useRef } from 'react';
import {
  PiBookOpenLight,
  PiCaretRightLight,
  PiPlusLight,
  PiEyeLight,
  PiXLight,
  PiUploadSimpleLight,
} from 'react-icons/pi';
const path = '/api/auth/admin-content-pages';
const blank = { title: '', slug: '', description: '', body: '', footer: false };
type Row = {
  id: string;
  revision: number;
  draft: typeof blank;
  liveSlug: string | null;
  changed: boolean;
  updatedAt: string;
};
const status = (r?: Row) =>
  !r?.liveSlug ? 'Bản nháp' : r.changed ? 'Có bản nháp mới' : 'Đã xuất bản';
export default function Editor() {
  const [rows, setRows] = useState<Row[] | null>(null),
    [row, select] = useState<Row>(),
    [d, set] = useState(blank),
    [query, search] = useState(''),
    [msg, say] = useState('Đang tải…'),
    [busy, lock] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    title = useRef<HTMLInputElement>(null);
  const dirty = JSON.stringify(row?.draft ?? blank) !== JSON.stringify(d);
  useEffect(() => {
    const abort = new AbortController();
    fetch(path, { signal: abort.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const list: Row[] = await r.json();
        if (abort.signal.aborted) return;
        setRows(list);
        select(list[0]);
        set(list[0]?.draft ?? blank);
        say('');
      })
      .catch(() => {
        if (!abort.signal.aborted)
          say(
            'Không thể tải trang nội dung. Kiểm tra quyền quản trị và tải lại.',
          );
      });
    function find(e: Event) {
      search((e as CustomEvent<string>).detail.trim().toLowerCase());
    }
    window.addEventListener('admin-search', find);
    return () => {
      abort.abort();
      window.removeEventListener('admin-search', find);
    };
  }, []);
  useEffect(() => {
    function leave(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    if (dirty) window.addEventListener('beforeunload', leave);
    return () => window.removeEventListener('beforeunload', leave);
  }, [dirty]);
  function choose(r?: Row) {
    if (busy || (dirty && !confirm('Bỏ các thay đổi chưa lưu?'))) return;
    select(r);
    set(r?.draft ?? blank);
    say('');
    if (!r) title.current?.focus();
  }
  async function save(action: string) {
    if (!rows || busy) return;
    if (!d.title.trim() || !d.body.trim())
      return say('Nhập tiêu đề và nội dung.');
    if (
      rows.some(
        (x) =>
          x.id !== row?.id &&
          (x.draft.slug === d.slug || x.liveSlug === d.slug),
      )
    )
      return say('Đường dẫn đã được sử dụng.');
    if (
      action === 'publish' &&
      !confirm('Xuất bản trang “' + d.title + '” và cập nhật chân trang?')
    )
      return;
    lock(true);
    say('Đang lưu…');
    try {
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          id: row?.id,
          revision: row?.revision ?? 0,
          content: d,
        }),
      });
      if (!res.ok)
        return say(
          res.status === 409
            ? 'Trùng đường dẫn hoặc phiên bản đã thay đổi. Vui lòng tải lại.'
            : 'Không lưu được trang. Kiểm tra nội dung và quyền truy cập.',
        );
      const next: Row = await res.json();
      setRows([next, ...rows.filter((x) => x.id !== next.id)]);
      select(next);
      set(next.draft);
      say(action === 'publish' ? 'Đã xuất bản' : 'Đã lưu bản nháp');
    } catch {
      say('Mất kết nối. Hãy thử lại.');
    } finally {
      lock(false);
    }
  }
  if (!rows) return <main>{msg}</main>;
  const list = rows.filter((r) =>
    (r.draft.title + ' ' + r.draft.slug).toLowerCase().includes(query),
  );
  return (
    <main id="pages41" inert={busy} onChange={() => say('')}>
      <div className="bar41">
        <div>
          <h1>Quản lý trang nội dung</h1>
          <p>
            Biên tập các trang giới thiệu, hỗ trợ và chính sách ở chân trang.
          </p>
        </div>
        <button className="green41" onClick={() => choose()}>
          <PiPlusLight /> Tạo trang
        </button>
      </div>
      <div className="grid41">
        <section>
          <h2>
            Danh sách trang <small>{list.length}</small>
          </h2>
          {list.map((r) => (
            <button
              key={r.id}
              className="item41"
              aria-pressed={r.id === row?.id}
              onClick={() => choose(r)}
            >
              <PiBookOpenLight />
              <span>
                {r.draft.title}
                <em>{status(r)}</em>
              </span>
              <PiCaretRightLight />
            </button>
          ))}
          {!list.length && <p>Không có trang phù hợp.</p>}
        </section>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save(
              ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)
                ?.value || 'draft',
            );
          }}
        >
          <div className="bar41">
            <h2>{row ? 'Chỉnh sửa nội dung' : 'Tạo trang'}</h2>
            <small>{dirty ? 'Chưa lưu' : status(row)}</small>
          </div>
          <div className="pair41">
            <label>
              Tiêu đề trang
              <input
                ref={title}
                required
                maxLength={65}
                value={d.title}
                onChange={(e) => set({ ...d, title: e.target.value })}
              />
            </label>
            <label>
              Đường dẫn
              <span className="slug41">
                /trang/
                <input
                  required
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  title="Ví dụ gioi-thieu"
                  maxLength={90}
                  value={d.slug}
                  onChange={(e) => set({ ...d, slug: e.target.value })}
                />
              </span>
            </label>
          </div>
          <label>
            Mô tả ngắn
            <textarea
              rows={2}
              maxLength={300}
              value={d.description}
              onChange={(e) => set({ ...d, description: e.target.value })}
            />
          </label>
          <label>
            Nội dung trang
            <textarea
              rows={9}
              required
              maxLength={20000}
              value={d.body}
              onChange={(e) => set({ ...d, body: e.target.value })}
            />
          </label>
          <div className="bar41 line41">
            <button
              type="button"
              role="switch"
              aria-checked={d.footer}
              onClick={() => {
                set({ ...d, footer: !d.footer });
                say('');
              }}
            >
              <i /> Hiện ở chân trang
            </button>
            <button type="button" onClick={() => dialog.current?.showModal()}>
              <PiEyeLight /> Xem trước
            </button>
          </div>
          <div className="bar41">
            <div>
              <p role="status">
                {msg ||
                  (dirty
                    ? 'Có thay đổi chưa lưu'
                    : row
                      ? 'Cập nhật ' +
                        new Date(row.updatedAt).toLocaleString('vi-VN')
                      : '')}
              </p>
              {row?.liveSlug && (
                <a
                  target="_blank"
                  rel="noopener"
                  href={'/trang/' + row.liveSlug}
                >
                  Mở trang đã xuất bản ↗
                </a>
              )}
            </div>
            <div className="actions41">
              <button className="mint41" value="draft">
                Lưu nháp
              </button>
              <button className="green41" value="publish">
                <PiUploadSimpleLight />
                Xuất bản
              </button>
            </div>
          </div>
        </form>
      </div>
      <dialog ref={dialog}>
        <div className="bar41">
          <b>LingoStep</b>
          <button aria-label="Đóng" onClick={() => dialog.current?.close()}>
            <PiXLight />
          </button>
        </div>
        <h1>{d.title}</h1>
        <p>{d.description}</p>
        <article>{d.body}</article>
      </dialog>
    </main>
  );
}
