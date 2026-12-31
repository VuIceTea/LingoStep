import Dashboard from '../dashboard';
import Analytics from './analytics';
export const metadata = {
  title: 'Báo cáo và thống kê · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={16}>
      <Analytics />
    </Dashboard>
  );
}
