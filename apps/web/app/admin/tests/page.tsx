import Dashboard from '../dashboard';
import Tests from './tests';
export const metadata = {
  title: 'Quản lý đề thi · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={4}>
      <Tests />
    </Dashboard>
  );
}
