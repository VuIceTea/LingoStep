import Dashboard from '../dashboard';
import Audit from './audit';
export const metadata = {
  title: 'Nhật ký hoạt động · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={20}>
      <Audit />
    </Dashboard>
  );
}
