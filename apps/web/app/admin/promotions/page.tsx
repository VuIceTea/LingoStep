import Dashboard from '../dashboard';
import Vouchers from '../vouchers/vouchers';
export const metadata = {
  title: 'Khuyến mãi & Flash Sale · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={19}>
      <Vouchers promotions />
    </Dashboard>
  );
}
