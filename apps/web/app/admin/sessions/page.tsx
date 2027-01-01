import Dashboard from '../dashboard';
import Sessions from './sessions';
export const metadata = {
  title: 'Phiên đăng nhập · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={23}>
      <Sessions />
    </Dashboard>
  );
}
