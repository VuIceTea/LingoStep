import Shell from '../trang/[slug]/shell';
import { api } from '../api/auth/session';
import { Questions } from './questions';
export const metadata = { title: 'Câu hỏi thường gặp · LingoStep' };
export default async function Page() {
  const r = await api('/faq').catch(() => null);
  return (
    <Shell>
      <main className="wrap" style={{ maxWidth: 940, paddingBlock: 48 }}>
        <a href="/" style={{ color: '#00765d' }}>
          ← Trang chủ
        </a>
        <article
          style={{
            marginTop: 24,
            background: 'white',
            borderRadius: 22,
            padding: 'clamp(18px,4vw,48px)',
            boxShadow: '0 8px 32px #103d360a',
          }}
        >
          <h1 style={{ fontSize: 'clamp(26px,4vw,38px)' }}>
            Câu hỏi thường gặp
          </h1>
          {r?.ok ? (
            <Questions {...await r.json()} />
          ) : (
            <p>Không thể tải câu hỏi. Vui lòng thử lại sau.</p>
          )}
        </article>
      </main>
    </Shell>
  );
}
