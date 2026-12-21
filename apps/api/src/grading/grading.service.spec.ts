import {PrismaService} from '../prisma/prisma.service.js';
import { Test } from '@nestjs/testing';
import { GradingModule } from './grading.module.js';
import { GradingService } from './grading.service.js';
it.each([
  ['choice', 'automatic'],
  ['fill_blank', 'automatic'],
  ['essay', 'manual'],
  ['unknown', 'unsupported'],
])('classifies %s', async (type, method) => {
  const mod = await Test.createTestingModule({
    imports: [GradingModule],
  }).overrideProvider(PrismaService).useValue({}).compile();
  try {
    expect(mod.get(GradingService).methodFor(type)).toBe(method);
  } finally {
    await mod.close();
  }
});
