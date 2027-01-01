import Dashboard from '../dashboard';
import Editor from './editor';
import './pages.css';
export const metadata = {
  title: 'Trang nội dung · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={26}>
      <Editor />
    </Dashboard>
  );
}
