import { z } from 'zod';
export const querySchema = z.strictObject({
  q: z.string().trim().min(1).max(100),
});
export const wordSchema = z.strictObject({
  word: z.string().trim().min(1).max(100),
  saved: z.boolean().optional(),
});
export type WordInput = z.infer<typeof wordSchema>;
export type LookupQuery = z.infer<typeof querySchema>;
export type Sense = {
  pos: string;
  meaning: string;
  gloss: string;
  example: string;
  translation: string;
};
export type Entry = {
  word: string;
  uk: string;
  us: string;
  senses: Sense[];
  related: string[];
  family: string[];
  phrases: string[];
};
