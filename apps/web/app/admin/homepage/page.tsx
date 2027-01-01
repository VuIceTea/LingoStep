import Dashboard from '../dashboard';
import Editor from './editor';
import './homepage.css';
export const metadata = {
  title: 'Quản lý trang chủ · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={25}>
      <Editor />
    </Dashboard>
  );
}
