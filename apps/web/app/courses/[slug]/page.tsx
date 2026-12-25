import { notFound } from 'next/navigation';
import { api } from '../../api/auth/session';
import Detail from './detail';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Chi tiết khóa học | LingoStep' };
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) notFound();
  const response = await api('/courses/' + slug).catch(() => null);
  if (response?.status === 404) notFound();
  if (!response?.ok)
    return (
      <main className="wrap section">
        <h2>Chưa tải được khóa học</h2>
        <p>Vui lòng thử lại sau.</p>
        <a href="/courses">Quay lại danh sách</a>
      </main>
    );
  return <Detail course={await response.json()} />;
}
