import { useState, useEffect } from 'react';
import { watchNotifications } from '../../student/live';
type Notices = {
  unread: number;
  items: {
    id: string;
    title: string;
    body: string;
    read_at: string | null;
    data: { key: string };
    created_at: string;
  }[];
};
const api = '/api/auth/admin-support';
export function useSupportBell(enabled: boolean) {
  const [data, set] = useState<Notices>();
  useEffect(() => {
    if (!enabled) return;
    let seq = 0;
    async function refresh() {
      const n = ++seq;
      try {
        const r = await fetch(api + '?alerts=1');
        if (!r.ok) return;
        const d = await r.json();
        if (seq === n) set(d);
      } catch {}
    }
    const stop = watchNotifications(true);
    window.addEventListener('support-changed', refresh);
    void refresh();
    return () => {
      seq++;
      stop();
      window.removeEventListener('support-changed', refresh);
    };
  }, [enabled]);
  return data;
}
export function SupportBell({ data }: { data?: Notices }) {
  if (!data?.items.length) return null;
  return (
    <div className="alerts33">
      <div>
        <b>Hỗ trợ học viên</b>
        {data.unread > 0 && (
          <button
            onClick={async () => {
              const r = await fetch(api + '?action=read', { method: 'POST' });
              if (r.ok) window.dispatchEvent(new Event('support-changed'));
            }}
          >
            Đánh dấu đã đọc
          </button>
        )}
      </div>
      {data.items.map((n) => (
        <a
          key={n.id}
          className={!n.read_at ? 'new33' : ''}
          href={'/admin/support?ticket=' + n.data.key}
        >
          <b>{n.title}</b>
          <span>{n.body}</span>
          <small>{new Date(n.created_at).toLocaleString('vi-VN')}</small>
        </a>
      ))}
    </div>
  );
}
