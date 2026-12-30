import Dashboard from '../../../dashboard';
import Lessons from './lessons';
export const metadata = {
  title: 'Quản lý nội dung khóa học · LingoStep',
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Dashboard active={2}>
      <Lessons course={(await params).id} />
    </Dashboard>
  );
}
