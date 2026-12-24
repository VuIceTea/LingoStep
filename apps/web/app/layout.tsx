import './home.css';
import type { Metadata } from 'next';
export const metadata: Metadata = {
  title: 'LingoStep • Học tiếng Anh và luyện thi',
  description:
    'Học tiếng Anh, ôn từ vựng và luyện thi IELTS, TOEIC cùng LingoStep.',
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body id="top">{children}</body>
    </html>
  );
}
