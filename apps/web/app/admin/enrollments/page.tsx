import Dashboard from '../dashboard';
import Enrollments from './enrollments';
export const metadata = {
  title: 'Quản lý ghi danh · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={15}>
      <Enrollments />
    </Dashboard>
  );
}
