import Dashboard from '../dashboard';
import Reviews from './reviews';
export const metadata = {
  title: 'Đánh giá khóa học · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={29}>
      <Reviews />
    </Dashboard>
  );
}
