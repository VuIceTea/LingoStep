import Dashboard from '../dashboard';
import Settings from './settings';
export const metadata = {
  title: 'Cài đặt hệ thống · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={11}>
      <Settings />
    </Dashboard>
  );
}
