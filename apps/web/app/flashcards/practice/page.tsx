import { FlashcardLibrary } from '../library-view';
export default async function PracticePage({
  searchParams,
}: {
  searchParams: Promise<{ deck?: string }>;
}) {
  const { deck } = await searchParams;
  return <FlashcardLibrary practicing reviewDeck={deck} />;
}
