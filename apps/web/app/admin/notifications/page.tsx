import Dashboard from '../dashboard';
import Campaigns from './campaigns';
export const metadata = {
  title: 'Quản lý thông báo · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={9}>
      <Campaigns />
    </Dashboard>
  );
}
