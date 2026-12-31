import Dashboard from '../dashboard';
import Reports from './reports';
export const metadata = {
  title: 'Quản lý báo cáo vi phạm · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={10}>
      <Reports />
    </Dashboard>
  );
}
