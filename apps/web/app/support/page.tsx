import Shell from '../trang/[slug]/shell';
import Inbox from './inbox';
export const metadata = {
  title: 'Yêu cầu hỗ trợ · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Shell>
      <Inbox />
    </Shell>
  );
}
