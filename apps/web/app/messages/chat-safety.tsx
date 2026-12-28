import { useEffect, useRef, useState } from 'react';
import { request } from '../student/client';
import { icon } from './icons';
import './chat-safety.css';

const path = 'me/chat-settings';
const policies = {
  everyone: 'Mọi học viên',
  following: 'Người tôi đang theo dõi',
  nobody: 'Không ai',
};
const reasons = {
  spam: 'Spam, quảng cáo',
  harassment: 'Quấy rối, xúc phạm',
  fraud: 'Lừa đảo',
  inappropriate: 'Nội dung không phù hợp',
  other: 'Lý do khác',
};
type Person = { id: string; name: string };
type State = {
  policy: keyof typeof policies;
  peers: (Person & { muted: boolean; blocked: boolean })[];
};
export type SafetyView =
  | { kind: 'settings' }
  | {
      kind: 'block' | 'mute' | 'report';
      peer: Person;
      message?: string;
      active?: boolean;
    };
export function ChatSafety({
  view,
  close,
  sync,
}: {
  view: SafetyView;
  close: () => void;
  sync: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [data, show] = useState<State>(),
    [busy, wait] = useState(false),
    [error, warn] = useState(''),
    [reason, select] = useState('spam'),
    [details, write] = useState(''),
    [done, finish] = useState(false),
    [retry, load] = useState(0);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    if (view.kind !== 'settings') return;
    let live = true;
    request<State>(path)
      .then((r) => {
        if (live) {
          show(r);
          warn('');
        }
      })
      .catch(() => {
        if (live) warn('Không tải được cài đặt.');
      });
    return () => {
      live = false;
    };
  }, [view.kind, retry]);
  async function save(suffix: string, body: object) {
    if (busy) return;
    wait(true);
    warn('');
    try {
      await request(
        path + suffix,
        view.kind === 'report' ? 'POST' : 'PUT',
        body,
      );
      if (view.kind === 'report') finish(true);
      else {
        sync();
        if (view.kind === 'settings') {
          show(undefined);
          load((v) => v + 1);
        } else close();
      }
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Không thể cập nhật.');
    } finally {
      wait(false);
    }
  }
  const title =
    view.kind === 'settings'
      ? 'Quyền riêng tư tin nhắn'
      : view.kind === 'report'
        ? 'Báo cáo vi phạm'
        : view.kind === 'block'
          ? view.active
            ? 'Chặn học viên'
            : 'Bỏ chặn học viên'
          : view.active
            ? 'Tắt thông báo'
            : 'Bật thông báo';
  return (
    <dialog className="safety54" ref={dialog} onCancel={close}>
      <div className="chatRow">
        <h2>{title}</h2>
        <button title="Đóng" className="round" onClick={close}>
          {icon('x')}
        </button>
      </div>
      {view.kind === 'settings' ? (
        data ? (
          <>
            <h3>Ai có thể nhắn tin cho tôi?</h3>
            <p>
              Áp dụng cho cả cuộc trò chuyện mới và hiện có khi hồ sơ công khai.
            </p>
            {Object.entries(policies).map(([key, text]) => (
              <button
                key={key}
                disabled={busy}
                className="option54"
                aria-pressed={key === data.policy}
                onClick={() => save('', { policy: key })}
              >
                {text}
                {data.policy === key && icon('check')}
              </button>
            ))}
            <h3>Học viên đã chặn và tắt thông báo</h3>
            {!data.peers.length && <p>Chưa có học viên trong danh sách.</p>}
            {data.peers.map((p) => (
              <div className="person54" key={p.id}>
                <b>{p.name}</b>
                {p.blocked && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      save('/' + p.id, { kind: 'blocked', active: false })
                    }
                  >
                    Bỏ chặn
                  </button>
                )}
                {p.muted && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      save('/' + p.id, { kind: 'muted', active: false })
                    }
                  >
                    Bật thông báo
                  </button>
                )}
              </div>
            ))}
          </>
        ) : error ? (
          <button onClick={() => load((v) => v + 1)}>Thử lại</button>
        ) : (
          <p>Đang tải…</p>
        )
      ) : view.kind === 'report' ? (
        done ? (
          <>
            <p role="status">Đã gửi báo cáo cho quản trị viên xem xét.</p>
            <button className="wide" onClick={close}>
              Hoàn tất
            </button>
          </>
        ) : (
          <>
            <p>
              Báo cáo {view.message ? 'tin nhắn của ' : ''}
              <b>{view.peer.name}</b>
            </p>
            <label>
              Lý do
              <select value={reason} onChange={(e) => select(e.target.value)}>
                {Object.entries(reasons).map(([key, text]) => (
                  <option value={key} key={key}>
                    {text}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Mô tả
              <textarea
                placeholder="Mô tả sự việc…"
                value={details}
                maxLength={1000}
                onChange={(e) => write(e.target.value)}
              />
            </label>
            <p>
              Quản trị viên sẽ nhận thông tin tài khoản, lý do và mô tả.
              {view.message &&
                ' Bản sao văn bản, tên tệp hoặc mã bài học của tin này được giữ để xét duyệt ngay cả khi tin bị thu hồi.'}
            </p>
            <button
              className="wide primary54"
              disabled={busy || !details.trim()}
              onClick={() =>
                save('/' + view.peer.id + '/report', {
                  reason,
                  details,
                  message: view.message,
                })
              }
            >
              Gửi báo cáo
            </button>
          </>
        )
      ) : (
        <>
          <p>
            <b>{view.peer.name}</b>
          </p>
          <p>
            {view.kind === 'block'
              ? view.active
                ? 'Cả hai sẽ không thể liên lạc qua tin nhắn hoặc thấy trạng thái trực tuyến của nhau trong chat. Lịch sử cũ vẫn được giữ.'
                : 'Hai bạn có thể liên lạc lại tùy theo quyền nhận tin của mỗi người.'
              : view.active
                ? 'Tin mới vẫn đến hộp thư nhưng không phát âm báo hoặc cộng vào số chưa đọc trên header.'
                : 'Tin chưa đọc sẽ được tính trên header. Âm báo tuân theo cài đặt chung.'}
          </p>
          <button
            className={
              'wide ' +
              (view.kind === 'block' && view.active ? 'red54' : 'primary54')
            }
            disabled={busy}
            onClick={() =>
              save('/' + view.peer.id, {
                kind: view.kind === 'block' ? 'blocked' : 'muted',
                active: view.active,
              })
            }
          >
            {title}
          </button>
          <button className="wide" onClick={close}>
            Hủy
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="danger">
          {error}
        </p>
      )}
    </dialog>
  );
}
