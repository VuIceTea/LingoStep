import Dashboard from '../dashboard';
import Accounts from './accounts';
export const metadata = {
  title: 'Học viên và tài khoản · LingoStep',
  robots: { index: false, follow: false },
};
export default function UsersPage() {
  return (
    <Dashboard>
      <Accounts />
    </Dashboard>
  );
}
