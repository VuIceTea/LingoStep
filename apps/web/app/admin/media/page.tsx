import Dashboard from '../dashboard';
import Library from './library';
export const metadata = {
  title: 'Thư viện media · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={6}>
      <Library />
    </Dashboard>
  );
}
