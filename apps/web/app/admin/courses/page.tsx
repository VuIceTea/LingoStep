import Dashboard from '../dashboard';
import Courses from './courses';
export const metadata = {
  title: 'Quản lý khóa học · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={2}>
      <Courses />
    </Dashboard>
  );
}
