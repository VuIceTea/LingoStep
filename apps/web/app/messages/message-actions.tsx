import { useRef, useState } from 'react';
import { request } from '../student/client';
import { icon } from './icons';
import './message-actions.css';

type Item = {
  id: string;
  mine: string | null;
  theirs: string | null;
  own: boolean;
  recalled: boolean;
  pinned: boolean;
};
const reactions = ['👍', '❤️', '😂', '😮', '😢', '👏'];
export function MessageActions({
  report,
  canSend,
  message: m,
  peer,
  answer,
  sync,
  warn,
}: {
  report: () => void;
  canSend: boolean;
  message: Item;
  peer: { id: string; name: string };
  answer: (id: string) => void;
  sync: () => void;
  warn: (s: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [mode, set] = useState<'actions' | 'react' | 'recall' | 'hide'>(
      'actions',
    ),
    [busy, wait] = useState(false);
  function open(kind: typeof mode) {
    set(kind);
    ref.current?.showModal();
  }
  async function apply(
    action: 'pin' | 'react' | 'recall' | 'hide',
    emoji?: string,
  ) {
    if (busy) return;
    wait(true);
    try {
      await request('me/messages/' + peer.id + '/action', 'PUT', {
        action,
        id: m.id,
        active: action === 'pin' ? !m.pinned : undefined,
        emoji:
          action === 'react' ? (emoji === m.mine ? null : emoji) : undefined,
      });
      warn('');
      sync();
    } catch {
      warn('Không cập nhật được tin nhắn. Hãy thử lại.');
      sync();
    } finally {
      wait(false);
      ref.current?.close();
    }
  }
  return (
    <>
      {!m.recalled && canSend && (
        <>
          <button
            className="tool52 pin53"
            disabled={busy}
            title={m.pinned ? 'Bỏ ghim' : 'Ghim tin nhắn'}
            aria-pressed={m.pinned}
            onClick={() => apply('pin')}
          >
            {icon('pin', 16)}
          </button>
          {(m.mine || m.theirs) && (
            <button
              className="react52"
              title={[
                m.mine ? 'Bạn ' + m.mine : '',
                m.theirs ? peer.name + ' ' + m.theirs : '',
              ]
                .filter(Boolean)
                .join(' · ')}
              onClick={() => open('react')}
            >
              {m.mine === m.theirs ? (
                m.mine + ' 2'
              ) : (
                <>
                  {m.mine}
                  {m.theirs}
                </>
              )}
            </button>
          )}
          <button
            className="tool52"
            title="Trả lời"
            onClick={() => answer(m.id)}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            >
              <path d="M10 4 2 11l8 7v-4q8 0 12 6Q21 8 10 8Z" />
            </svg>
          </button>
          <button
            className="tool52"
            title="Thả cảm xúc"
            onClick={() => open('react')}
          >
            {icon('smile', 16)}
          </button>
        </>
      )}
      <button
        className="tool52"
        title="Thêm thao tác"
        onClick={() => open(!m.recalled ? 'actions' : 'hide')}
      >
        •••
      </button>
      <dialog className="actions52" ref={ref}>
        <div className="chatRow">
          <h2>
            {mode === 'react'
              ? 'Thả cảm xúc'
              : mode === 'actions'
                ? 'Tùy chọn tin nhắn'
                : mode === 'hide'
                  ? 'Xóa phía tôi?'
                  : 'Thu hồi tin nhắn?'}
          </h2>
          <button
            className="round"
            title="Đóng"
            onClick={() => ref.current?.close()}
          >
            {icon('x')}
          </button>
        </div>
        {mode === 'react' ? (
          <>
            <div className="choices52">
              {reactions.map((r) => (
                <button
                  key={r}
                  aria-pressed={m.mine === r}
                  disabled={busy}
                  onClick={() => apply('react', r)}
                >
                  {r}
                </button>
              ))}
            </div>
            {m.mine && (
              <button className="wide" onClick={() => apply('react', m.mine!)}>
                Bỏ cảm xúc
              </button>
            )}
          </>
        ) : mode === 'actions' ? (
          <>
            {m.own ? (
              <button className="wide" onClick={() => set('recall')}>
                Thu hồi
              </button>
            ) : (
              <button
                className="wide"
                onClick={() => {
                  ref.current?.close();
                  report();
                }}
              >
                Báo cáo tin nhắn
              </button>
            )}
            <button className="wide" onClick={() => set('hide')}>
              Xóa phía tôi
            </button>
          </>
        ) : (
          <>
            <p>
              {mode === 'hide'
                ? 'Tin nhắn sẽ biến mất khỏi cuộc trò chuyện của bạn. Người kia vẫn giữ bản của họ.'
                : 'Nội dung sẽ bị gỡ ở cả hai phía. Người nhận có thể đã đọc hoặc lưu tệp.'}
            </p>
            <button
              className="wide confirm52"
              disabled={busy}
              onClick={() => apply(mode)}
            >
              {mode === 'hide' ? 'Xóa phía tôi' : 'Thu hồi'}
            </button>
            <button className="wide" onClick={() => ref.current?.close()}>
              Hủy
            </button>
          </>
        )}
      </dialog>
    </>
  );
}
