import Dashboard from '../../dashboard';
import Editor from './editor';
export const metadata = {
  title: 'Cấu trúc đề thi · LingoStep',
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Dashboard active={4}>
      <Editor id={(await params).id} />
    </Dashboard>
  );
}
