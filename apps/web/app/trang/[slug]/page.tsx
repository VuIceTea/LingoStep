import { notFound } from 'next/navigation';
import { api } from '../../api/auth/session';
import Shell from './shell';
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) notFound();
  const res = await api('/content-pages/' + slug);
  if (res.status === 404) notFound();
  if (!res.ok) throw Error('Không thể tải nội dung');
  const page = await res.json();
  return (
    <Shell>
      <main
        className="wrap"
        style={{ maxWidth: 900, paddingBlock: 48, overflowWrap: 'anywhere' }}
      >
        <a href="/" style={{ color: '#00765d' }}>
          ← Trang chủ
        </a>
        <article
          style={{
            marginTop: 24,
            background: 'white',
            borderRadius: 22,
            padding: 'clamp(20px,4vw,54px)',
            boxShadow: '0 8px 32px #103d360a',
            lineHeight: 1.85,
            whiteSpace: 'pre-wrap',
          }}
        >
          <h1 style={{ fontSize: 'clamp(26px,4vw,40px)', lineHeight: 1.25 }}>
            {page.title}
          </h1>
          <p style={{ color: '#53716b', marginBlock: 20 }}>
            {page.description}
          </p>
          {page.body}
        </article>
      </main>
    </Shell>
  );
}
