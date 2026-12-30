import type { Card } from './study';
export type Deck = {
  cover_id?:string|null;
  id: string;
  name: string;
  description?: string | null;
  category: string;
  topic: string;
  template: string | null;
  saved: boolean;
};
type Template = Pick<Deck, 'name' | 'category' | 'topic'> & {
  template: string;
  cards: Card[];
};
export type Library = {
  decks: Deck[];
  cards: Card[];
  templates: Template[];
  now: string;
};
export type Set14 = Deck & { cards: Card[]; starter?: boolean };
export function sets(data?: Library): Set14[] {
  if (!data) return [];
  const map = new Map<string, Card[]>();
  for (const c of data.cards) {
    const key = c.deck_id || 'loose';
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(c);
  }
  const decks = data.decks.map((d) => ({ ...d, cards: map.get(d.id) || [] }));
  if (map.has('loose'))
    decks.push({
      id: 'loose',
      name: 'Thẻ chưa phân bộ',
      category: 'Của tôi',
      saved: false,
      template: null,
      topic: 'Khác',
      cards: map.get('loose')!,
    });
  return [
    ...decks,
    ...data.templates.map((t) => ({
      ...t,
      id: t.template,
      starter: true,
      saved: false,
    })),
  ];
}
