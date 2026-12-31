import Orders from '../../my-orders/orders';
export const metadata = {
  title: 'Kết quả thanh toán | LingoStep',
  robots: { index: false },
};
export default function Page() {
  return <Orders result />;
}
