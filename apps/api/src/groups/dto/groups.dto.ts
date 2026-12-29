import { cursor } from '../../lessons/dto/messages.dto.js';
import { z } from 'zod';
export const create = z.strictObject({
  name: z.string().trim().min(1).max(80),
});
export const send = z.strictObject({
  mentions: z.array(z.uuid().toLowerCase()).max(20).optional(),
  reply: cursor.optional(),
  body: z.string().trim().min(1).max(3000),
});
export const history = z.strictObject({
  kind: z
    .enum(['search', 'pins', 'images', 'files', 'audio', 'study'])
    .optional(),
  q: z
    .string()
    .trim()
    .max(100)
    .regex(/^[^\x00]*$/)
    .optional(),
  before: z
    .string()
    .regex(/^[1-9]\d{0,18}$/)
    .refine((v) => v.length < 19 || v <= '9223372036854775807')
    .optional(),
});
const title = z.string().trim().min(1).max(180);
export const study = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('poll'),
    title,
    choices: z
      .array(z.string().trim().min(1).max(100))
      .min(2)
      .max(8)
      .refine((a) => new Set(a.map((s) => s.toLowerCase())).size === a.length),
  }),
  z.strictObject({ kind: z.literal('event'), title, start: z.iso.datetime() }),
  z.strictObject({
    kind: z.enum(['course', 'test', 'deck']),
    resource: z.uuid(),
  }),
]);
export type Study = z.infer<typeof study>;
export const command = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('study'), study }),
  z.strictObject({
    action: z.literal('vote'),
    id: cursor,
    choice: z.int().min(0).max(7).nullable(),
  }),
  z.strictObject({
    action: z.literal('remind'),
    id: cursor,
    minutes: z
      .union([
        z.literal(0),
        z.literal(5),
        z.literal(15),
        z.literal(30),
        z.literal(60),
      ])
      .nullable(),
  }),

  z.strictObject({ action: z.literal('read'), through: cursor }),
  z.strictObject({ action: z.enum(['typing', 'mute']), active: z.boolean() }),
  z.strictObject({
    action: z.enum(['hide', 'recall', 'pin', 'unpin']),
    id: cursor,
  }),
  z.strictObject({
    action: z.literal('react'),
    id: cursor,
    emoji: z.enum(['👍', '❤️', '😂', '😮', '😢', '👏']).nullable(),
  }),
  create.extend({ action: z.literal('rename') }),
  z.strictObject({
    action: z.enum(['invite', 'remove', 'promote', 'demote', 'transfer']),
    user: z.uuid().toLowerCase(),
  }),
  z.strictObject({ action: z.enum(['accept', 'decline', 'leave', 'delete']) }),
]);
export type Create = z.infer<typeof create>;
export type Send = z.infer<typeof send>;
export type History = z.infer<typeof history>;
export type Command = z.infer<typeof command>;
