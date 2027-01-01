import Dashboard from '../dashboard';
import Security from './security';
export const metadata = {
  title: 'Tổng quan bảo mật · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={24}>
      <Security />
    </Dashboard>
  );
}
