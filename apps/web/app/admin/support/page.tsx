import Dashboard from '../dashboard';
import Inbox from '../../support/inbox';
export const metadata = {
  title: 'Hỗ trợ học viên · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={28}>
      <Inbox admin />
    </Dashboard>
  );
}
