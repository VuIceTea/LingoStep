import { Injectable, NotFoundException } from '@nestjs/common';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { PrismaService } from '../prisma/prisma.service.js';
import { starters } from '../flashcards/starter-decks.js';
import type { Entry, WordInput, Sense } from './dto/dictionary.dto.js';
import { featured } from './featured.js';

const load = createRequire(import.meta.url);
type Vi = [string, string, string?];
const pos: Record<string, string> = {
  noun: 'Danh từ',
  verb: 'Động từ',
  adjective: 'Tính từ',
  adverb: 'Trạng từ',
  pronoun: 'Đại từ',
  preposition: 'Giới từ',
  phrase: 'Cụm từ',
  interjection: 'Thán từ',
  conjunction: 'Liên từ',
  proverb: 'Tục ngữ',
  determiner: 'Từ hạn định',
  abbreviation: 'Viết tắt',
  'proper noun': 'Danh từ riêng',
  numeral: 'Số từ',
  particle: 'Tiểu từ',
  auxiliary: 'Trợ động từ',
  'prepositional phrase': 'Cụm giới từ',
  classifier: 'Loại từ',
  symbol: 'Ký hiệu',
  postposition: 'Hậu giới từ',
};
const normalize = (s: string) =>
  s.toLowerCase().trim().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
const starter = new Map(
  starters.flatMap((d) => d.cards.map((c) => [c.front, c] as const)),
);
const dictionary = new Map<string, Vi[]>();
for (const file of ['dict-1', 'dict-2', 'capital']) {
  const source: Record<string, [Vi[]]> = load(
    '@langle/en-vi/' + file + '.json',
  );
  for (const [key, [senses]] of Object.entries(source)) {
    const word = normalize(key);
    if (word.length <= 100 && !dictionary.has(word))
      dictionary.set(word, senses);
  }
}
const uk = new Map(
  readFileSync(
    new URL('../../resources/ipa/en_UK.txt', import.meta.url),
    'utf8',
  )
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split('\t') as [string, string]),
);
const us: Record<string, string> = load('@langle/en/ipa.json');
const lemmas: Record<string, string> = load('@langle/en/lemmas.json');
const ranks = new Map<string, number>(
  (load('@langle/en/freq.json') as string[]).map((w, i) => [w, i]),
);
const words = [
  ...new Set([
    ...dictionary.keys(),
    ...starter.keys(),
    ...Object.keys(featured),
  ]),
].sort();
const defsIndex: { file: string; first: string; last: string }[] = load(
  '@langle/en-defs/index.json',
).shards;
function gloss(word: string, tag: string) {
  const file = defsIndex.find(
    (shard) => word >= shard.first && word <= shard.last,
  )?.file;
  if (!file) return '';
  const entries: Record<string, [string, string][]> = load(
    '@langle/en-defs/' + file,
  );
  return Object.hasOwn(entries, word)
    ? (entries[word].find(([p]) => p === tag)?.[1] ?? '')
    : '';
}
function prefix(text: string) {
  let l = 0,
    h = words.length;
  while (l < h) {
    const mid = (l + h) >> 1;
    if (words[mid] < text) l = mid + 1;
    else h = mid;
  }
  const result: string[] = [];
  for (; l < words.length && words[l].startsWith(text); l++)
    result.push(words[l]);
  return result;
}
function brief(word: string) {
  const sense = dictionary.get(word)?.[0];
  const f = Object.hasOwn(featured, word) ? featured[word] : undefined;
  return {
    word,
    meaning: f?.[3][0][0] ?? starter.get(word)?.back ?? sense?.[1] ?? '',
    pos:
      f?.[0] ??
      starter.get(word)?.part_of_speech ??
      pos[sense?.[0] ?? ''] ??
      '',
  };
}
@Injectable()
export class DictionaryService {
  constructor(private readonly db: PrismaService) {}
  suggest(input: string) {
    const q = normalize(input);
    const rank = (w: string) =>
      w === q ? -1 : (ranks.get(w) ?? 100000 + w.length);
    return prefix(q)
      .sort((a, b) => rank(a) - rank(b))
      .slice(0, 6)
      .map(brief);
  }
  lookup(input: string) {
    let word = normalize(input);
    if (
      !dictionary.has(word) &&
      !starter.has(word) &&
      !Object.hasOwn(featured, word) &&
      Object.hasOwn(lemmas, word)
    )
      word = lemmas[word];
    const f = Object.hasOwn(featured, word) ? featured[word] : undefined;
    const card = starter.get(word);
    const rows = dictionary.get(word);
    if (!f && !rows && !card)
      throw new NotFoundException('Chưa có từ này trong từ điển.');
    const seen = new Set<string>();
    const senses: Sense[] = f
      ? f[3].map(([meaning, gloss, example, translation]) => ({
          pos: f[0],
          meaning,
          gloss,
          example,
          translation,
        }))
      : [];
    if (!f && card)
      senses.push({
        pos: card.part_of_speech,
        meaning: card.back,
        example: card.example,
        translation: '',
        gloss: '',
      });
    if (!f)
      for (const [tag, meaning, definition] of rows ?? []) {
        if (senses.some((s) => s.meaning === meaning)) continue;
        senses.push({
          pos: pos[tag] ?? tag,
          meaning,
          gloss: definition || (!seen.has(tag) ? gloss(word, tag) : ''),
          example: '',
          translation: '',
        });
        seen.add(tag);
      }
    const result: Entry = {
      word,
      uk: f?.[1] ?? card?.phonetic ?? uk.get(word) ?? '',
      us: f?.[2] ?? (Object.hasOwn(us, word) ? us[word] : ''),
      senses,
      related: f?.[4] ?? [],
      family: f?.[5] ?? [],
      phrases: f?.[6] ?? prefix(word + ' ').slice(0, 8),
    };
    return {
      ...result,
      family: result.family.map(brief),
      more: result.family.length
        ? []
        : this.suggest(word.slice(0, 3))
            .filter((r) => r.word !== word)
            .slice(0, 3),
    };
  }
  async personal(user_id: string) {
    const [recent, saved] = await this.db.$transaction([
      this.db.dictionaryWord.findMany({
        where: { user_id },
        orderBy: { viewed_at: 'desc' },
        take: 5,
      }),
      this.db.dictionaryWord.findMany({
        where: { user_id, saved: true },
        orderBy: { viewed_at: 'desc' },
      }),
    ]);
    return {
      recent: recent.map((r) => brief(r.word)),
      saved: saved.map((r) => brief(r.word)),
    };
  }
  async remember(user_id: string, input: WordInput) {
    const { word } = this.lookup(input.word);
    await this.db.dictionaryWord.upsert({
      where: { user_id_word: { word, user_id } },
      create: { user_id, word, saved: input.saved ?? false },
      update: {
        viewed_at: new Date(),
        ...(input.saved === undefined ? {} : { saved: input.saved }),
      },
    });
    return this.personal(user_id);
  }
}
