import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service.js';
const text = (max: number) => z.string().trim().min(1).max(max);
const topic = text(35),
  id = text(50),
  revision = z.int().nonnegative();
const fields = z.object({
  topic,
  question: text(180),
  answer: text(5000),
  status: z.enum(['draft', 'published', 'hidden']),
});
const board = z.object({
  topics: z.array(topic),
  rows: z.array(fields.extend({ id })),
});
export const faqInput = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('topic'), topic, revision }),
  z.strictObject({ action: z.literal('move'), id, target: id, revision }),
  fields
    .extend({ action: z.literal('save'), id: id.optional(), revision })
    .strict(),
]);
type Input = z.infer<typeof faqInput>;
@Injectable()
export class FaqService {
  constructor(private db: PrismaService) {}
  async read() {
    const { revision, content } = await this.db.faqBoard.findUniqueOrThrow({
      where: { id: 1 },
    });
    return { revision, ...board.parse(content) };
  }
  async visible() {
    const { topics, rows } = await this.read();
    const items = rows
      .filter((r) => r.status === 'published')
      .map(({ id, topic, question, answer }) => ({
        id,
        topic,
        question,
        answer,
      }));
    return {
      topics: topics.filter((t) => items.some((x) => x.topic === t)),
      rows: items,
    };
  }
  async save(input: Input) {
    const { revision, topics, rows } = await this.read();
    if (revision !== input.revision) throw new ConflictException();
    if (input.action === 'topic') {
      if (topics.some((t) => t.toLowerCase() === input.topic.toLowerCase()))
        throw new BadRequestException();
      topics.push(input.topic);
    } else if (input.action === 'move') {
      const from = rows.findIndex((r) => r.id === input.id),
        to = rows.findIndex((r) => r.id === input.target);
      if (from < 0 || to < 0) throw new BadRequestException();
      rows.splice(to, 0, rows.splice(from, 1)[0]);
    } else {
      const { topic, question, answer, status } = input;
      if (!topics.includes(topic)) throw new BadRequestException();
      const row = {
        id: input.id ?? randomUUID(),
        topic,
        question,
        answer,
        status,
      };
      if (input.id) {
        const i = rows.findIndex((r) => r.id === input.id);
        if (i < 0) throw new BadRequestException();
        rows[i] = row;
      } else rows.unshift(row);
    }
    const { count } = await this.db.faqBoard.updateMany({
      where: { id: 1, revision },
      data: { content: { topics, rows }, revision: { increment: 1 } },
    });
    if (!count) throw new ConflictException();
    return { topics, rows, revision: revision + 1 };
  }
}
