import { request } from './client';

// Message bodies are loaded only through the authenticated API.
export function watchNotifications(admin=false) {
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
      const { ticket } = admin ? await fetch('/api/auth/admin-support?action=live-ticket',{method:'POST'}).then(r=>{if(!r.ok)throw Error();return r.json()}) : await request<{ ticket: string }>(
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
        if(stopped||typeof e.data!=='string')return
        const [type,peer,id,kind]=e.data.split(':')
        if(type==='ready'||type==='support'||admin&&type==='changed')window.dispatchEvent(new Event('support-changed'))
        if(type==='group-typing'||type==='group-idle')window.dispatchEvent(new CustomEvent('group-typing',{detail:{group:peer,user:id,active:type==='group-typing'}}))
        if(type==='group-summary')window.dispatchEvent(new Event('group-summary'))
        if(type==='group-incoming'){
          window.dispatchEvent(new CustomEvent('chat-incoming',{detail:{group:peer,id:'group-'+id,mention:kind==='mention'}}))
          window.dispatchEvent(new Event('groups-changed'))
        }
        if(['typing','idle','incoming'].includes(type)&&/^[a-f0-9-]{36}$/.test(peer)){
          window.dispatchEvent(new CustomEvent('chat-typing',{detail:{peer,active:type==='typing'}}))
          if(type==='incoming')window.dispatchEvent(new CustomEvent('chat-incoming',{detail:{peer,id}}))
        }
        if(['ready','messages-changed','incoming'].includes(type))window.dispatchEvent(new Event('messages-changed'));
        if(['ready','messages-changed','groups-changed'].includes(type))window.dispatchEvent(new CustomEvent('groups-changed',{detail:{group:peer,message:id}}));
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
