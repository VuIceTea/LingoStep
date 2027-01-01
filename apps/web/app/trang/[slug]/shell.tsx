'use client';
import '../../student/student.css';
import { useState, useEffect, type ReactNode } from 'react';
import { Header } from '../../home/header';
import { Footer } from '../../home/footer';
import { Panel } from '../../home/panel';
import type { Account } from '../../student/client';
export default function Shell({ children }: { children: ReactNode }) {
  const [panel, set] = useState(''),
    [user, account] = useState<Account | null>(null);
  useEffect(() => {
    fetch('/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then(account)
      .catch(() => account(null));
  }, []);
  function open(name: string) {
    if (name === 'login' || name === 'register') location.assign('/' + name);
    else set(name);
  }
  return (
    <div id={user?.roles?.includes('student') ? 'student' : undefined}>
      <Header open={open} user={user} />
      {children}
      <Footer open={open} />
      {panel && <Panel name={panel} open={open} signedIn={!!user} />}
    </div>
  );
}
