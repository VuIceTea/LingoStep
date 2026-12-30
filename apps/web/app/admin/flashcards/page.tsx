import Dashboard from '../dashboard';
import Flashcards from './flashcards';
export const metadata = {
  title: 'Quản lý Flashcard · LingoStep',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Dashboard active={6}>
      <Flashcards />
    </Dashboard>
  );
}
