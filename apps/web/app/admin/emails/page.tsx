import Dashboard from '../dashboard';
import Emails from './emails';
export const metadata = {
  title: 'Email hệ thống · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={31}>
      <Emails />
    </Dashboard>
  );
}
