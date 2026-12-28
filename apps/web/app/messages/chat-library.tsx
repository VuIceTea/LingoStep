import { useState, useRef, useEffect } from 'react';
import { request } from '../student/client';
import { Attachment, type ChatFile } from './attachments';
import { icon } from './icons';
import './chat-library.css';

const tabs = {
  search: 'Tin nhắn',
  pins: 'Đã ghim',
  images: 'Ảnh',
  files: 'Tệp',
  audio: 'Âm thanh',
};
export type Category = keyof typeof tabs;
type Hit = {
  id: string;
  at: string;
  own: boolean;
  body: string | null;
  file: ChatFile | null;
  pinned: boolean;
};
type Result = { items: Hit[]; more: boolean };
function excerpt(body: string, q: string) {
  const norm = (v: string) =>
    v
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replaceAll('đ', 'd');
  const text = body.normalize('NFC'),
    term = q.trim().normalize('NFC');
  const index = norm(text).indexOf(norm(term));
  if (index < 0 || !term)
    return text.length > 200 ? text.slice(0, 200) + '…' : text;
  return (
    <>
      {index > 64 ? '…' : ''}
      {text.slice(Math.max(0, index - 64), index)}
      <mark>{text.slice(index, index + term.length)}</mark>
      {text.slice(index + term.length, index + term.length + 96)}
      {text.length > index + term.length + 96 ? '…' : ''}
    </>
  );
}
export function ChatLibrary({
  peer,
  tab,
  close,
  jump,
  revision,
  sync,
}: {
  peer: { id: string; name: string };
  tab: Category;
  close: () => void;
  jump: (id: string) => void;
  revision: number;
  sync: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    [kind, select] = useState(tab),
    [page, go] = useState(1),
    [q, search] = useState(''),
    [data, show] = useState<Result>(),
    [error, warn] = useState(''),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    let live = true;
    const t = setTimeout(
      () => {
        request<Result>(
          'me/messages/' +
            peer.id +
            '/library?kind=' +
            kind +
            '&page=' +
            page +
            '&q=' +
            encodeURIComponent(q.trim()),
        )
          .then((result) => {
            if (!live) return;
            if (!result.items.length && page > 1) {
              go(page - 1);
              return;
            }
            show(result);
            warn('');
          })
          .catch(() => {
            if (live) {
              show(undefined);
              warn('Không tải được dữ liệu.');
            }
          });
      },
      q ? 220 : 0,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [kind, page, q, peer.id, revision]);
  function move(n: number) {
    go(n);
    show(undefined);
    warn('');
  }
  async function pin(m: Hit) {
    setBusy(true);
    try {
      await request('me/messages/' + peer.id + '/action', 'PUT', {
        action: 'pin',
        active: !m.pinned,
        id: m.id,
      });
      sync();
    } catch {
      warn('Không cập nhật được tin ghim.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="library53"
      onCancel={close}
      aria-label="Kho trò chuyện"
    >
      <div className="chatRow">
        <h2>Kho trò chuyện</h2>
        <button className="round" title="Đóng" onClick={close}>
          {icon('x')}
        </button>
      </div>
      <p className="sub">{peer.name}</p>
      <div className="tabs53">
        {(Object.keys(tabs) as Category[]).map((k) => (
          <button
            key={k}
            aria-pressed={kind === k}
            onClick={() => {
              if (k !== kind) {
                select(k);
                search('');
                move(1);
              }
            }}
          >
            {tabs[k]}
          </button>
        ))}
      </div>
      <label className="search group">
        {icon('search')}
        <input
          type="search"
          placeholder={
            kind === 'search'
              ? 'Tìm nội dung hoặc tên tệp…'
              : kind === 'pins'
                ? 'Tìm tin đã ghim…'
                : 'Tìm theo tên tệp…'
          }
          value={q}
          maxLength={100}
          onChange={(e) => {
            search(e.target.value);
            move(1);
          }}
        />
      </label>
      {error ? (
        <p role="alert">
          {error} <button onClick={sync}>Thử lại</button>
        </p>
      ) : !data ? (
        <p role="status">Đang tìm…</p>
      ) : !data.items.length ? (
        <p className="empty53">
          {q
            ? 'Không tìm thấy kết quả phù hợp.'
            : 'Chưa có nội dung trong mục này.'}
        </p>
      ) : (
        <>
          <div
            className={'results53 ' + (kind === 'images' ? 'photos53' : '')}
            key={kind + page}
          >
            {data.items.map((m) => (
              <div className="hit53" key={m.id}>
                <div className="chatRow">
                  <b className="clip">{m.own ? 'Bạn' : peer.name}</b>
                  <button
                    className="tool52 pin53"
                    disabled={busy}
                    aria-pressed={m.pinned}
                    title={m.pinned ? 'Bỏ ghim' : 'Ghim tin nhắn'}
                    onClick={() => pin(m)}
                  >
                    {icon('pin', 17)}
                  </button>
                </div>
                {m.file ? (
                  <Attachment file={m.file} id={m.id} loaded={() => {}} />
                ) : (
                  <button className="excerpt53" onClick={() => jump(m.id)}>
                    {excerpt(m.body ?? 'Bài học đã chia sẻ', q)}
                  </button>
                )}
                <div className="chatRow">
                  <time>
                    {new Date(m.at).toLocaleString('vi-VN', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </time>
                  <button className="jump53" onClick={() => jump(m.id)}>
                    Đến tin nhắn {icon('right', 13)}
                  </button>
                </div>
              </div>
            ))}
          </div>
          {(page > 1 || data.more) && (
            <div className="chatRow">
              <button
                className="tab"
                disabled={page === 1}
                onClick={() => move(page - 1)}
              >
                Trước
              </button>
              Trang {page}
              <button
                className="tab"
                disabled={!data.more}
                onClick={() => move(page + 1)}
              >
                Sau
              </button>
            </div>
          )}
        </>
      )}
    </dialog>
  );
}
