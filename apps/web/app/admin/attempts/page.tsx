import Dashboard from '../dashboard';
import Attempts from './attempts';
export const metadata = {
  title: 'Quản lý lượt thi · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={12}>
      <Attempts />
    </Dashboard>
  );
}
