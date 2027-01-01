import Dashboard from '../dashboard';
import Inbox from './inbox';
export const metadata = {
  title: 'Liên hệ và góp ý · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={30}>
      <Inbox />
    </Dashboard>
  );
}
