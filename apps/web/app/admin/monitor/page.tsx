import Dashboard from '../dashboard';
import Monitor from './monitor';
export const metadata = {
  title: 'Sức khỏe hệ thống · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={22}>
      <Monitor />
    </Dashboard>
  );
}
