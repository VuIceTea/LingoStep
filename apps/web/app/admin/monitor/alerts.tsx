'use client';
import { request } from '../../student/client';
import { useEffect, useState } from 'react';
import './alerts.css';
const api = '/api/auth/admin-monitor';
type Settings = {
  limits: Record<'api' | 'db' | 'media' | 'disk', number>;
  email: boolean;
  verified: boolean;
  transport: string;
  address: string;
};
const labels = {
  api: 'API (ms)',
  db: 'PostgreSQL (ms)',
  media: 'Kho media (ms)',
  disk: 'Ổ lưu trữ (%)',
};
export function Preferences() {
  const [config, set] = useState<Settings>(),
    [message, tell] = useState(''),
    [busy, wait] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(api + '?view=preferences', { cache: 'no-store', signal: ctrl.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        set(await r.json());
      })
      .catch(() => {
        if (!ctrl.signal.aborted) tell('Không tải được cấu hình.');
      });
    return () => ctrl.abort();
  }, []);
  if (!config) return <p>{message || 'Đang tải…'}</p>;
  const ready = config.verified && config.transport !== 'disabled';
  return (
    <form
      className="limits33"
      onChange={() => tell('')}
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const limits = Object.fromEntries(
          Object.keys(labels).map((k) => [k, Number(f.get(k))]),
        );
        wait(true);
        try {
          const res = await fetch(api + '?action=preferences', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ limits, email: ready && f.has('email') }),
          });
          if (!res.ok) throw Error();
          tell('Đã lưu. Ngưỡng mới áp dụng từ lần đo tiếp theo.');
        } catch {
          tell('Không lưu được cấu hình. Kiểm tra lại các ngưỡng.');
        } finally {
          wait(false);
        }
      }}
    >
      <p>
        Áp dụng chung cho hệ thống. Chỉ số chạm ngưỡng hoặc mất phản hồi sẽ tạo
        cảnh báo.
      </p>
      <div>
        {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
          <label key={k}>
            {labels[k]}
            <input
              required
              name={k}
              type="number"
              min="1"
              max={k === 'disk' ? 100 : 5500}
              step={k === 'disk' ? 0.1 : 1}
              defaultValue={config.limits[k]}
            />
          </label>
        ))}
      </div>
      <p>Chuông Admin báo khi có sự cố và khi hệ thống phục hồi.</p>
      <label className="mail33">
        <input
          type="checkbox"
          name="email"
          defaultChecked={config.email && ready}
          disabled={!ready}
        />
        Nhận cả hai thông báo qua email
      </label>
      <small>
        {config.address} ·{' '}
        {!config.verified
          ? 'Cần xác minh email'
          : config.transport === 'smtp'
            ? 'SMTP'
            : config.transport === 'file'
              ? 'Chỉ lưu thư vào tệp'
              : 'Gửi thư đang tắt'}
      </small>
      {!config.verified && config.transport !== 'disabled' && (
        <button
          type="button"
          style={{ marginTop: 12 }}
          disabled={busy}
          className="filter24"
          onClick={async () => {
            wait(true);
            try {
              await request('me/email-verification', 'POST');
              tell(
                'Hãy mở liên kết xác minh trong email, sau đó mở lại cấu hình để bật nhận thư.',
              );
            } catch (e) {
              tell(
                e instanceof Error ? e.message : 'Không gửi được thư xác minh.',
              );
            } finally {
              wait(false);
            }
          }}
        >
          Gửi liên kết xác minh
        </button>
      )}
      <p role="status">{message}</p>
      <button className="btn solid" disabled={busy}>
        Lưu cấu hình
      </button>
    </form>
  );
}
type Inbox = {
  unread: number;
  seen: number;
  items: {
    id: number;
    title: string;
    at: number;
    body: string;
    restored: number;
  }[];
};
export function useAlerts(enabled: boolean) {
  const [inbox, set] = useState<Inbox>();
  useEffect(() => {
    if (!enabled) return;
    let seq = 0,
      last = 0;
    async function load() {
      const n = ++seq;
      try {
        const r = await fetch(api + '?view=inbox', { cache: 'no-store' });
        if (r.status === 401) { location.replace('/login'); return; }
        if (!r.ok) return;
        const d = await r.json();
        if (seq === n) {
          set(d);
          last = Date.now();
        }
      } catch {}
    }
    const stream = new EventSource(api + '?events=1');
    stream.onmessage = () => void load();
    const timer = setInterval(() => {
      if (Date.now() - last > 21000) void load();
    }, 10000);
    void load();
    return () => {
      seq++;
      stream.close();
      clearInterval(timer);
    };
  }, [enabled]);
  async function read() {
    if (!inbox?.items.length) return;
    const r = await fetch(api + '?action=read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: inbox.items[0].id }),
    });
    if (!r.ok) throw Error();
    set(await r.json());
  }
  return { inbox, read };
}
export function AlertList({ inbox, read }: ReturnType<typeof useAlerts>) {
  const [failed, fail] = useState(false);
  return (
    <div className="alerts33">
      <div>
        <b>Giám sát hệ thống</b>
        {!!inbox?.unread && (
          <button
            onClick={() => {
              fail(false);
              void read().catch(() => fail(true));
            }}
          >
            Đánh dấu đã đọc
          </button>
        )}
      </div>
      {failed && <p role="alert">Chưa cập nhật được trạng thái đọc.</p>}
      {!inbox?.items.length && <p>Chưa có thông báo hệ thống.</p>}
      {inbox?.items.map((n) => (
        <a
          href={n.title.startsWith('Bảo mật ·')?'/admin/sessions':'/admin/monitor'}
          key={n.id}
          className={n.id > inbox.seen ? 'new33' : ''}
        >
          <b style={{ color: n.restored ? '#00755c' : '#bc2742' }}>{n.title}</b>
          <span>{n.body}</span>
          <small>
            {new Date(n.at).toLocaleString('vi-VN', {
              timeZone: 'Asia/Ho_Chi_Minh',
            })}
            {n.id > inbox.seen ? ' · Chưa đọc' : ''}
          </small>
        </a>
      ))}
    </div>
  );
}
