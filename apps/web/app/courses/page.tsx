import { api } from '../api/auth/session';
import Catalog, { type Card } from './catalog';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Khóa học | LingoStep' };
async function load() {
  const cards: Card[] = [];
  for (let page = 1; ; page++) {
    const response = await api('/courses/catalog/cards?limit=100&page=' + page);
    if (!response.ok) throw Error('Course API unavailable');
    const result = await response.json();
    cards.push(...result.data);
    if (!result.meta.hasNextPage) return cards;
  }
}
export default async function Courses() {
  return <Catalog cards={await load().catch(() => null)} />;
}
