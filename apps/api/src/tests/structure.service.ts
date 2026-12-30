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
          groups: p.questionGroups.map((g) => ({
            id: g.id,
            name: g.prompt_md ?? '',
            audio: g.audio_id,
            qs: g.questions.map((q) => {
              if (
                q.type !== 'choice' ||
                q.subtype !== 'single' ||
                p.grading_mode !== 'auto'
              )
                supported = false;
              const a = q.answerKeys[0],
                key = answerKeyResponse.shape.key_data.safeParse(
                  a?.key_data,
                ).data;
              return {
                id: q.id,
                text: q.prompt_md,
                answers:
                  createdQuestion.shape.choice_config.safeParse(q.choice_config)
                    .data?.choices ?? [],
                correct:
                  key && 'correctIndexes' in key ? key.correctIndexes[0] : -1,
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
        if (d.parts.length < v.testSections.length) conflict();
        for (const [i, p] of d.parts.entries()) {
          const old = v.testSections[i];
          if (d.versionId && p.id !== old?.id) conflict();
          if (
            old &&
            (old.grading_mode !== 'auto' ||
              p.groups.length < old.questionGroups.length)
          )
            conflict();
          const sid = old?.id ?? randomUUID();
          if (!old)
            sections.push({
              id: sid,
              test_version_id: v.id,
              position:
                (v.testSections.at(-1)?.position ?? 0) + sections.length + 1,
              code: 'P-' + sid.slice(0, 12),
              title: p.name,
              skill: p.skill,
              grading_mode: 'auto',
            });
          else if (old.title !== p.name || old.skill !== p.skill)
            await tx.testSection.update({
              where: { id: sid },
              data: { title: p.name, skill: p.skill },
            });
          for (const [j, g] of p.groups.entries()) {
            const prev = old?.questionGroups[j];
            if (d.versionId && g.id !== prev?.id) conflict();
            const gid = prev?.id ?? randomUUID(),
              prompt = g.name.trim() || null;
            if (!prev)
              bundles.push({
                id: gid,
                test_version_id: v.id,
                section_id: sid,
                position: (old?.questionGroups.at(-1)?.position ?? 0) + j + 1,
                prompt_md: prompt,
                audio_id: g.audio,
              });
            else if (prev.prompt_md !== prompt || prev.audio_id !== g.audio)
              await tx.questionGroup.update({
                where: { id: gid },
                data: { prompt_md: prompt, audio_id: g.audio },
              });
            const existing = new Map(prev?.questions.map((q) => [q.id, q]));
            if (
              prev?.questions.some(
                (q) => q.type !== 'choice' || q.subtype !== 'single',
              )
            )
              conflict();
            let pos = prev?.questions.at(-1)?.position ?? 0;
            for (const q of g.qs) {
              const prior =
                d.versionId && q.id ? existing.get(q.id) : undefined;
              if (d.versionId && q.id && !prior) conflict();
              const id = prior?.id ?? randomUUID(),
                fields = {
                  prompt_md: q.text,
                  choice_config: { choices: q.answers },
                  image_id: q.image,
                  max_points: q.points,
                },
                answer = {
                  key_data: { correctIndexes: [q.correct] },
                  explanation_md: q.why.trim() || null,
                };
              if (prior) {
                existing.delete(id);
                if (
                  prior.prompt_md !== q.text ||
                  prior.image_id !== q.image ||
                  Number(prior.max_points) !== q.points ||
                  JSON.stringify(prior.choice_config) !==
                    JSON.stringify(fields.choice_config)
                )
                  await tx.question.update({ where: { id }, data: fields });
                const a = prior.answerKeys[0];
                if (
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
                  type: 'choice',
                  subtype: 'single',
                  position: ++pos,
                  test_version_id: v.id,
                  section_id: sid,
                  group_id: gid,
                });
                keys.push({ question_id: id, ...answer });
              }
            }
            removed.push(...existing.keys());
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
          await tx.answerKey.createMany({ data: keys });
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
