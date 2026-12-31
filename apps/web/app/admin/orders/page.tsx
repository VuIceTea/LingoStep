import Dashboard from '../dashboard';
import Orders from './orders';
export const metadata = {
  title: 'Đơn hàng và thanh toán · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={17}>
      <Orders />
    </Dashboard>
  );
}
