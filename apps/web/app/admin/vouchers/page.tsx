import Dashboard from '../dashboard';
import Vouchers from './vouchers';
export const metadata = {
  title: 'Mã giảm giá · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={18}>
      <Vouchers />
    </Dashboard>
  );
}
