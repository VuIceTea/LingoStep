import Dashboard from '../dashboard';
import Permissions from './permissions';
export const metadata = {
  title: 'Vai trò và phân quyền · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={13}>
      <Permissions />
    </Dashboard>
  );
}
