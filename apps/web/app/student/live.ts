import { request } from './client';

// Only invalidations cross the socket. Both views reload through the authenticated API.
export function watchNotifications() {
  let stopped = false,
    attempts = 0;
  let socket: WebSocket | undefined,
    retry: number | undefined,
    refresh: number | undefined;
  const changed = () => {
    if (stopped || refresh !== undefined) return;
    refresh = window.setTimeout(() => {
      refresh = undefined;
      window.dispatchEvent(new Event('notifications-changed'));
    }, 120);
  };
  function reconnect() {
    if (stopped) return;
    retry = window.setTimeout(
      connect,
      Math.min(30000, 1000 * 2 ** attempts++) + Math.random() * 500,
    );
  }
  async function connect() {
    try {
      const { ticket } = await request<{ ticket: string }>(
        'notifications/live-ticket',
        'POST',
      );
      if (stopped) return;
      const url = new URL('/api/v1/notifications/live', window.location.origin);
      url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      if (
        process.env.NODE_ENV !== 'production' ||
        ['localhost', '127.0.0.1'].includes(location.hostname)
      )
        url.port = '3000';
      const ws = new WebSocket(
        process.env.NEXT_PUBLIC_NOTIFICATIONS_WS_URL || url.href,
      );
      socket = ws;
      ws.onopen = () => ws.send(ticket);
      ws.onmessage = (e) => {
        if (!stopped && ['ready','messages-changed'].includes(e.data)) window.dispatchEvent(new Event('messages-changed'));
        if (e.data === 'ready') attempts = 0;
        if (!stopped && (e.data === 'feed-changed' || e.data === 'ready')) {
          window.dispatchEvent(new Event('feed-changed'));
        }
        if (e.data === 'ready' || e.data === 'changed') changed();
      };
      ws.onclose = reconnect;
    } catch {
      reconnect();
    }
  }
  void connect();
  const visible = () => {
    if (document.visibilityState === 'visible') changed();
  };
  document.addEventListener('visibilitychange', visible);
  return () => {
    stopped = true;
    document.removeEventListener('visibilitychange', visible);
    clearTimeout(retry);
    clearTimeout(refresh);
    socket?.close();
  };
}
