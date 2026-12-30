import { Injectable, ConflictException } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import type { SampleInput } from './dto/bank.dto.js';
const levels = ['easy', 'medium', 'hard'] as const;
export function quotas(count: number, ratios: SampleInput['ratios']) {
  const weights = levels.map((k) => ratios[k] * count);
  const result = weights.map((v) => Math.floor(v / 100));
  const remaining = count - result.reduce((a, b) => a + b, 0);
  const order = [0, 1, 2].sort(
    (a, b) => (weights[b] % 100) - (weights[a] % 100),
  );
  for (const i of order.slice(0, remaining)) result[i]++;
  return result;
}
function shuffle<T>(items: T[]) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
// Residual paths allow a scarce level to be reassigned to a skill that has no other options.
export function allocate(
  targets: number[],
  counts: number[],
  capacity: number[][],
) {
  const source = targets.length + counts.length,
    sink = source + 1;
  const graph = Array.from({ length: sink + 1 }, () =>
    Array<number>(sink + 1).fill(0),
  );
  targets.forEach((n, i) => {
    graph[source][i] = n;
    capacity[i].forEach((c, j) => (graph[i][targets.length + j] = c));
  });
  counts.forEach((n, j) => (graph[targets.length + j][sink] = n));
  while (true) {
    const prev = graph.map(() => -1),
      queue = [source];
    prev[source] = source;
    for (const from of queue) {
      if (from === sink) break;
      for (const to of shuffle(graph.map((_, i) => i))) {
        if (graph[from][to] > 0 && prev[to] === -1) {
          prev[to] = from;
          queue.push(to);
        }
      }
    }
    if (prev[sink] === -1) break;
    let size = Infinity;
    for (let v = sink; v !== source; v = prev[v])
      size = Math.min(size, graph[prev[v]][v]);
    for (let v = sink; v !== source; v = prev[v]) {
      graph[prev[v]][v] -= size;
      graph[v][prev[v]] += size;
    }
  }
  if (targets.some((_, i) => graph[source][i] > 0)) return null;
  return targets.map((_, i) =>
    counts.map((_, j) => graph[targets.length + j][i]),
  );
}
@Injectable()
export class BankSampleService {
  constructor(private readonly db: PrismaService) {}
  async sample(input: SampleInput) {
    const { skills, examTypeId, count, ratios } = input;
    return this.db.$transaction(
      async (tx) => {
        const rows = await tx.bankQuestion.findMany({
          where: {
            exam_type_id: examTypeId,
            exam_type: { status: 'active' },
            skill: { in: skills.map((x) => x.skill) },
          },
          select: { id: true, skill: true, difficulty: true },
        });
        const groups = skills.map((s) =>
          levels.map((l) =>
            rows
              .filter((r) => r.skill === s.skill && r.difficulty === l)
              .map((x) => x.id),
          ),
        );
        const available = groups.map((g) => g.map((ids) => ids.length));
        const required = quotas(count, ratios);
        const plan = allocate(
          skills.map((x) => x.count),
          required,
          available,
        );
        if (!plan) return { required, available, data: [] };
        const ids = groups.flatMap((g, i) =>
          shuffle(
            g.flatMap((bucket, j) => shuffle(bucket).slice(0, plan[i][j])),
          ),
        );
        const found = await tx.bankQuestion.findMany({
          where: { id: { in: ids } },
          include: { exam_type: { select: { code: true, status: true } } },
        });
        if (found.length !== count) throw new ConflictException();
        const map = new Map(found.map((x) => [x.id, x]));
        return { required, available, data: ids.map((id) => map.get(id)!) };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
}
