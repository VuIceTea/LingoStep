import Dashboard from '../dashboard';
import ExamTypes from './exam-types';
export const metadata = {
  title: 'Danh mục kỳ thi · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={3}>
      <ExamTypes />
    </Dashboard>
  );
}
