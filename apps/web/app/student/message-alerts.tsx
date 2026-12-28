import { useEffect, useRef, useState } from 'react';
import { request } from './client';
import './message-alerts.css';

type Summary = {
  total: number;
  items: { id: string; name: string; count: number }[];
};
const preference = 'lingostep.messageSound';
function enabled() {
  try {
    return localStorage.getItem(preference) !== 'off';
  } catch {
    return true;
  }
}

export default function MessageAlerts({
  expanded,
  toggle,
}: {
  expanded: boolean;
  toggle: () => void;
}) {
  const [data, set] = useState<Summary>(),
    [sound, setSound] = useState(true),
    [failed, fail] = useState(false);
  const audio = useRef<AudioContext | null>(null),
    seq = useRef(0),
    muted = useRef(false);
  async function load() {
    const key = ++seq.current;
    try {
      const r = await request<Summary>('me/messages/unread');
      if (key === seq.current) {
        set(r);
        fail(false);
      }
    } catch {
      if (key === seq.current) fail(true);
    }
  }
  function unlock() {
    if (muted.current || !window.AudioContext) return;
    try {
      const context = (audio.current ??= new AudioContext());
      if (context.state === 'suspended') void context.resume().catch(() => {});
    } catch {}
  }
  function ping() {
    const c = audio.current;
    if (!c || c.state !== 'running' || muted.current) return;
    const tone = c.createOscillator(),
      volume = c.createGain(),
      now = c.currentTime;
    tone.frequency.setValueAtTime(880, now);
    volume.gain.setValueAtTime(0, now);
    volume.gain.linearRampToValueAtTime(0.09, now + 0.008);
    volume.gain.exponentialRampToValueAtTime(0.0001, now + 0.29);
    tone.connect(volume).connect(c.destination);
    tone.start(now);
    tone.stop(now + 0.3);
  }
  useEffect(() => {
    function preferenceChanged() {
      muted.current = !enabled();
      setSound(!muted.current);
    }
    preferenceChanged();
    let timer: number | undefined;
    function refresh() {
      clearTimeout(timer);
      timer = window.setTimeout(load, 100);
    }
    function incoming(event: Event) {
      const { id } = (event as CustomEvent).detail;
      if (muted.current || !audio.current || audio.current.state !== 'running')
        return;
      const once = () => {
        if (muted.current || audio.current?.state !== 'running') return;
        try {
          const key = 'lingostep.lastPing';
          if (localStorage.getItem(key) === id) return;
          localStorage.setItem(key, id);
        } catch {}
        ping();
      };
      if (navigator.locks)
        void navigator.locks.request('lingostep.messageSound', once);
      else once();
    }
    function visible() {
      if (!document.hidden) refresh();
    }
    const fallback = setInterval(visible, 60000);
    window.addEventListener('messages-changed', refresh);
    window.addEventListener('chat-incoming', incoming);
    window.addEventListener('storage', preferenceChanged);
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    document.addEventListener('visibilitychange', visible);
    return () => {
      clearInterval(fallback);
      clearTimeout(timer);
      seq.current++;
      window.removeEventListener('messages-changed', refresh);
      window.removeEventListener('chat-incoming', incoming);
      window.removeEventListener('storage', preferenceChanged);
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      document.removeEventListener('visibilitychange', visible);
      void audio.current?.close();
      audio.current = null;
    };
  }, []);
  useEffect(() => {
    void load();
  }, [expanded]);
  const total = data?.total || 0;
  return (
    <>
      <button
        className="mail50"
        aria-expanded={expanded}
        aria-label={'Tin nhắn, ' + total + ' chưa đọc'}
        onClick={toggle}
      >
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M21.5 11.5a9.5 9 0 0 1-9.5 9 11 11 0 0 1-4-.75L2.5 21.5 4 16.4A8.7 8.7 0 0 1 2.5 11.5a9.5 9 0 1 1 19 0Z" />
          <path strokeWidth="2.6" d="M8 11.5h.01M12 11.5h.01M16 11.5h.01" />
        </svg>
        {!!total && <b aria-live="polite">{total > 99 ? '99+' : total}</b>}
      </button>
      {expanded && (
        <div className="popup mailPanel50">
          <strong>Tin nhắn · {total} chưa đọc</strong>
          {failed ? (
            <button onClick={load}>Không tải được. Thử lại</button>
          ) : !data ? (
            <small>Đang tải…</small>
          ) : !total ? (
            <small>Bạn đã đọc hết tin nhắn.</small>
          ) : (
            data.items.map((p) => (
              <a key={p.id} href={'/messages?peer=' + p.id}>
                <span>{p.name}</span>
                <b>{p.count}</b>
              </a>
            ))
          )}
          <button
            role="switch"
            aria-checked={sound}
            onClick={() => {
              muted.current = sound;
              setSound(!sound);
              try {
                localStorage.setItem(preference, sound ? 'off' : 'on');
              } catch {}
              if (!sound) {
                unlock();
                ping();
              }
            }}
          >
            Âm báo tin nhắn
            <i />
          </button>
          <a className="open50" href="/messages">
            Xem tất cả tin nhắn →
          </a>
        </div>
      )}
    </>
  );
}
