import { FlashcardLibrary } from '../library-view';

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ deck?: string }> }) {
  const { deck } = await searchParams;
  return <FlashcardLibrary reviewing reviewDeck={deck} />;
}
