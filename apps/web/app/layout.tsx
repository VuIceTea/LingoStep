import './home.css';
import type { Metadata } from 'next';
import { SiteProvider, type Site } from './site';
import { cache } from 'react';
import { api } from './api/auth/session';
const read = cache(async (): Promise<Partial<Site>> => {
  try {
    const r = await api('/website-settings');
    if (r.ok) return await r.json();
  } catch {}
  return {};
});
export async function generateMetadata(): Promise<Metadata> {
  const s = await read();
  return {
    title:
      (s.name || 'LingoStep') +
      ' • ' +
      (s.slogan || 'Học tiếng Anh và luyện thi'),
    description:
      s.desc ||
      'Học tiếng Anh, ôn từ vựng và luyện thi IELTS, TOEIC cùng LingoStep.',
    ...(s.logo ? { icons: { icon: s.logo } } : {}),
  };
}
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi">
      <body id="top">
        <SiteProvider initial={await read()}>{children}</SiteProvider>
      </body>
    </html>
  );
}
