import { notFound } from 'next/navigation';
import ProfileView from '../profile';

export const metadata = { title: 'Hồ sơ công khai | LingoStep', robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (id !== 'me' && !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) notFound();
  return <ProfileView publicId={id} />;
}
