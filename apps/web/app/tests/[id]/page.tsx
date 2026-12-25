import { notFound } from 'next/navigation';
import { api } from '../../api/auth/session';
import Detail from './detail';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Chi tiết đề thi | LingoStep' };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[a-f0-9-]{36}$/i.test(id)) notFound();
  const response = await api('/tests/' + id).catch(() => null);
  if (response?.status === 404 || response?.status === 400) notFound();
  if (!response?.ok)
    return (
      <main className="wrap section">
        <h2>Chưa tải được đề thi</h2>
        <p>Vui lòng thử lại sau.</p>
        <a href="/tests">Quay lại thư viện đề thi</a>
      </main>
    );
  return <Detail key={id} exam={await response.json()} />;
}
