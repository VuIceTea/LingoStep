import Dashboard from '../dashboard';
import Backups from './backups';
export const metadata = {
  title: 'Sao lưu và khôi phục · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={21}>
      <Backups />
    </Dashboard>
  );
}
