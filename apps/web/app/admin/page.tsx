import Operations from './operations';
import Dashboard from './dashboard';
export const metadata = {
  title: 'Tổng quan quản trị · LingoStep',
  robots: { index: false, follow: false },
};
export default function Admin() {
  return (
    <Dashboard active={0}>
      <Operations />
    </Dashboard>
  );
}
