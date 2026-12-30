import Dashboard from '../dashboard';
import Certificates from './certificates';
export const metadata = {
  title: 'Quản lý chứng chỉ · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={7}>
      <Certificates />
    </Dashboard>
  );
}
