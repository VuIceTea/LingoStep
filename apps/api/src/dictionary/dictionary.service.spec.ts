import { DictionaryService } from './dictionary.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { NotFoundException } from '@nestjs/common';
const service = new DictionaryService({} as PrismaService);
it('suggests the exact word first', () =>
  expect(service.suggest(' ImProve ')[0].word).toBe('improve'));
it('loads real translations beyond the examples', () =>
  expect(service.lookup('computer').senses[0].meaning).toContain('máy tính'));
it('returns IPA and bilingual examples', () =>
  expect(service.lookup('improve').senses[1].translation).toContain('tiến bộ'));
it('rejects unknown keys', () =>
  expect(() => service.lookup('__proto__')).toThrow(NotFoundException));
