import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { isReadyMedia, mediaSelect } from '../media/media-link.js';
import type { StructureDto } from './dto/structure.dto.js';
import { createdQuestion } from './dto/create-question.dto.js';
import { answerKeyResponse } from './dto/set-answer-key.dto.js';

const tree = {
  orderBy: { position: 'asc' },
  include: {
    questionGroups: {
      orderBy: { position: 'asc' },
      include: {
        questions: {
          orderBy: { position: 'asc' },
          include: { answerKeys: true },
        },
      },
    },
  },
} as const;
export async function readStructure(
  db: PrismaService,
  id: string,
  versionId?: string,
) {
  return db.$transaction(
    async (tx) => {
      const test = await tx.test.findUnique({
        where: { id },
        select: {
          title: true,
          archived_at: true,
          testVersions: {
            orderBy: { version_no: 'desc' },
            select: { id: true, version_no: true, status: true },
          },
        },
      });
      if (!test) throw new NotFoundException();
      const key = versionId ?? test.testVersions[0]?.id;
      const version = key
        ? await tx.testVersion.findUnique({
            where: { id: key, test_id: id },
            include: { testSections: tree },
          })
        : null;
      if (key && !version) throw new NotFoundException();
      let supported = true;
      const parts =
        version?.testSections.map((p) => ({
          id: p.id,
          name: p.title,
          skill: p.skill,
          manual:
            p.grading_mode === 'manual' &&
            !p.questionGroups.some((g) =>
              g.questions.some((q) => q.type === 'essay'),
            ),
          groups: p.questionGroups.map((g) => ({
            id: g.id,
            name: g.prompt_md ?? '',
            audio: g.audio_id,
            qs: g.questions.map((q) => {
              const kind = q.type === 'choice' ? q.subtype : q.type;
              if (!['single', 'multiple', 'essay', 'fill_blank'].includes(kind))
                supported = false;
              const a = q.answerKeys[0],
                key = answerKeyResponse.shape.key_data.safeParse(
                  a?.key_data,
                ).data;
              return {
                id: q.id,
                text: q.prompt_md,
                kind,
                answers:
                  kind === 'fill_blank'
                    ? key && 'acceptedAnswers' in key
                      ? key.acceptedAnswers
                      : ['']
                    : (createdQuestion.shape.choice_config.safeParse(
                        q.choice_config,
                      ).data?.choices ?? []),
                correct:
                  kind === 'multiple'
                    ? key && 'correctIndexes' in key
                      ? key.correctIndexes
                      : []
                    : kind === 'single'
                      ? key && 'correctIndexes' in key
                        ? key.correctIndexes[0]
                        : -1
                      : null,
                why: a?.explanation_md ?? '',
                image: q.image_id,
                points: Number(q.max_points),
              };
            }),
          })),
        })) ?? [];
      return {
        title: test.title,
        archived: !!test.archived_at,
        versions: test.testVersions,
        supported,
        versionId: key ?? null,
        revision: version?.updated_at ?? null,
        seconds: version?.duration_seconds ?? 7200,
        parts,
      };
    },
    { isolationLevel: 'RepeatableRead' },
  );
}

export async function saveStructure(
  db: PrismaService,
  testId: string,
  d: StructureDto,
) {
  try {
    return await db.$transaction(
      async (tx) => {
        const test = await tx.test.findUnique({
          where: { id: testId, archived_at: null },
          select: {
            title: true,
            testVersions: {
              take: 1,
              orderBy: { version_no: 'desc' },
              select: { version_no: true },
            },
          },
        });
        if (!test) throw new ConflictException('Đề thi không khả dụng.');
        const conflict = (): never => {
          throw new ConflictException(
            'Bản nháp đã thay đổi hoặc không thể chỉnh sửa.',
          );
        };
        const v = d.versionId
          ? await tx.testVersion.update({
              where: {
                id: d.versionId,
                test_id: testId,
                status: 'draft',
                updated_at: d.revision ? new Date(d.revision) : conflict(),
              },
              data: { duration_seconds: d.seconds, updated_at: new Date() },
              include: { testSections: tree },
            })
          : await tx.testVersion.create({
              data: {
                test_id: testId,
                version_no: (test.testVersions[0]?.version_no ?? 0) + 1,
                title_snapshot: test.title,
                duration_seconds: d.seconds,
                status: 'draft',
                scoring_config: {},
              },
              include: { testSections: tree },
            });
        const groups = d.parts.flatMap((p) => p.groups),
          questions = groups.flatMap((g) => g.qs);
        const ids = [
          ...groups.map((g) => g.audio),
          ...questions.map((q) => q.image),
        ].filter((s): s is string => !!s);
        const media = new Map(
          (
            await tx.mediaAsset.findMany({
              where: { id: { in: ids } },
              select: { id: true, ...mediaSelect },
            })
          ).map((a) => [a.id, a]),
        );
        if (
          groups.some(
            (g) =>
              g.audio && !isReadyMedia(media.get(g.audio) ?? null, 'audio'),
          ) ||
          questions.some(
            (q) =>
              q.image && !isReadyMedia(media.get(q.image) ?? null, 'image'),
          )
        )
          throw new BadRequestException('Học liệu không hợp lệ.');
        const sections: Prisma.TestSectionCreateManyInput[] = [],
          bundles: Prisma.QuestionGroupCreateManyInput[] = [],
          items: Prisma.QuestionCreateManyInput[] = [],
          keys: Prisma.AnswerKeyCreateManyInput[] = [];
        const removed: string[] = [];
        // Free only occupied positions that move. Negative positions remain inside this transaction.
        function match<T extends { id: string; position: number }>(
          stored: T[],
          incoming: { id?: string }[],
          allowDelete = false,
        ) {
          const byId = new Map(stored.map((x) => [x.id, x]));
          const moved: string[] = [];
          const rows = incoming.map((x, n) => {
            if (!d.versionId || !x.id) return undefined;
            const row = byId.get(x.id) ?? conflict();
            byId.delete(x.id);
            if (row.position !== n + 1) moved.push(row.id);
            return row;
          });
          if (!allowDelete && byId.size) conflict();
          return { rows, moved, deleted: [...byId.keys()] };
        }
        const parts = match(v.testSections, d.parts);
        if (parts.moved.length)
          await tx.testSection.updateMany({
            where: { id: { in: parts.moved } },
            data: { position: { multiply: -1 } },
          });
        for (const [i, p] of d.parts.entries()) {
          const old = parts.rows[i];
          const grading_mode =
            p.manual ||
            p.groups.some((g) => g.qs.some((q) => q.kind === 'essay'))
              ? 'manual'
              : 'auto';
          const sid = old?.id ?? randomUUID();
          if (!old)
            sections.push({
              id: sid,
              test_version_id: v.id,
              position: i + 1,
              code: 'P-' + sid.slice(0, 12),
              title: p.name,
              skill: p.skill,
              grading_mode,
            });
          else if (
            old.title !== p.name ||
            old.skill !== p.skill ||
            old.grading_mode !== grading_mode ||
            old.position !== i + 1
          )
            await tx.testSection.update({
              where: { id: sid },
              data: {
                title: p.name,
                skill: p.skill,
                grading_mode,
                position: i + 1,
              },
            });
          const grouped = match(old?.questionGroups ?? [], p.groups);
          if (grouped.moved.length)
            await tx.questionGroup.updateMany({
              where: { id: { in: grouped.moved } },
              data: { position: { multiply: -1 } },
            });
          for (const [j, g] of p.groups.entries()) {
            const prev = grouped.rows[j];
            const gid = prev?.id ?? randomUUID(),
              prompt = g.name.trim() || null;
            if (!prev)
              bundles.push({
                id: gid,
                test_version_id: v.id,
                section_id: sid,
                position: j + 1,
                prompt_md: prompt,
                audio_id: g.audio,
              });
            else if (
              prev.prompt_md !== prompt ||
              prev.audio_id !== g.audio ||
              prev.position !== j + 1
            )
              await tx.questionGroup.update({
                where: { id: gid },
                data: { prompt_md: prompt, audio_id: g.audio, position: j + 1 },
              });
            const sorted = match(prev?.questions ?? [], g.qs, true);
            const displaced = [...sorted.moved, ...sorted.deleted];
            if (displaced.length)
              await tx.question.updateMany({
                where: { id: { in: displaced } },
                data: { position: { multiply: -1 } },
              });
            removed.push(...sorted.deleted);
            for (const [n, q] of g.qs.entries()) {
              const prior = sorted.rows[n],
                id = prior?.id ?? randomUUID();
              const choice = q.kind === 'single' || q.kind === 'multiple';
              const fields = {
                type: choice ? 'choice' : q.kind,
                subtype: choice ? q.kind : 'text',
                position: n + 1,
                prompt_md: q.text,
                choice_config: choice ? { choices: q.answers } : Prisma.DbNull,
                image_id: q.image,
                max_points: q.points,
              };
              const answer =
                q.kind === 'essay'
                  ? null
                  : {
                      key_data:
                        q.kind === 'fill_blank'
                          ? { acceptedAnswers: q.answers }
                          : {
                              correctIndexes:
                                q.kind === 'single' ? [q.correct] : q.correct,
                            },
                      explanation_md: q.why.trim() || null,
                    };
              if (prior) {
                if (
                  prior.position !== n + 1 ||
                  prior.type !== fields.type ||
                  prior.subtype !== fields.subtype ||
                  prior.prompt_md !== q.text ||
                  prior.image_id !== q.image ||
                  Number(prior.max_points) !== q.points ||
                  JSON.stringify(prior.choice_config) !==
                    JSON.stringify(choice ? fields.choice_config : null)
                )
                  await tx.question.update({ where: { id }, data: fields });
                const a = prior.answerKeys[0];
                if (!answer) {
                  if (a)
                    await tx.answerKey.delete({ where: { question_id: id } });
                } else if (
                  !a ||
                  a.explanation_md !== answer.explanation_md ||
                  JSON.stringify(a.key_data) !== JSON.stringify(answer.key_data)
                )
                  await tx.answerKey.upsert({
                    where: { question_id: id },
                    create: { question_id: id, ...answer },
                    update: answer,
                  });
              } else {
                items.push({
                  id,
                  ...fields,
                  test_version_id: v.id,
                  section_id: sid,
                  group_id: gid,
                });
                if (answer) keys.push({ question_id: id, ...answer });
              }
            }
          }
        }
        if (removed.length) {
          await tx.answerKey.deleteMany({
            where: { question_id: { in: removed } },
          });
          await tx.question.deleteMany({ where: { id: { in: removed } } });
        }
        if (sections.length)
          await tx.testSection.createMany({ data: sections });
        if (bundles.length)
          await tx.questionGroup.createMany({ data: bundles });
        if (items.length) {
          await tx.question.createMany({ data: items });
          if (keys.length) await tx.answerKey.createMany({ data: keys });
        }
        return { id: v.id };
      },
      { isolationLevel: 'Serializable', timeout: 15000 },
    );
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      ['P2025', 'P2002', 'P2034', 'P2003'].includes(err.code)
    )
      throw new ConflictException('Dữ liệu đã thay đổi. Hãy tải lại trang.');
    throw err;
  }
}
