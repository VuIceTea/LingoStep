import Dashboard from '../dashboard';
import Editor from './editor';
import './faq.css';
export const metadata = {
  title: 'Câu hỏi thường gặp · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={27}>
      <Editor />
    </Dashboard>
  );
}
