import { useEffect, useRef, useState } from 'react';
import { request } from '../student/client';

export function useTyping(id: string) {
  const [typing, set] = useState('');
  const last = useRef(0),
    stop = useRef<number | undefined>(undefined);
  useEffect(() => {
    let expiry: number | undefined;
    function receive(event: Event) {
      const { peer, active } = (event as CustomEvent).detail;
      if (peer !== id) return;
      clearTimeout(expiry);
      set(active ? peer : '');
      if (active) expiry = window.setTimeout(() => set(''), 4500);
    }
    window.addEventListener('chat-typing', receive);
    return () => {
      window.removeEventListener('chat-typing', receive);
      clearTimeout(expiry);
      clearTimeout(stop.current);
      last.current = 0;
      set('');
    };
  }, [id]);
  function signal(active: boolean) {
    clearTimeout(stop.current);
    if (!id || (!active && !last.current)) return;
    if (active) stop.current = window.setTimeout(() => signal(false), 2400);
    if (active && Date.now() - last.current < 1600) return;
    last.current = active ? Date.now() : 0;
    void request('me/messages/' + id + '/typing', 'PUT', { active }).catch(
      () => {},
    );
  }
  return { typing: !!id && typing === id, signal };
}
