import Dashboard from '../dashboard';
import Bank from './bank';
export const metadata = {
  title: 'Ngân hàng câu hỏi · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={5}>
      <Bank />
    </Dashboard>
  );
}
