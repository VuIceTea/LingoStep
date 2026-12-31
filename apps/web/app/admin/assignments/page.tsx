import Dashboard from '../dashboard';
import Assignments from './assignments';
export const metadata = {
  title: 'Phân công giáo viên · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={14}>
      <Assignments />
    </Dashboard>
  );
}
