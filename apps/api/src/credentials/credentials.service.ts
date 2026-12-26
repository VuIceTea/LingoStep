import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes, randomUUID } from 'node:crypto';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { progressPercent } from '../lessons/course-learning.js';
import { signCredential, verifyCredential } from './credential-signing.js';
import { verifyCredentialOnChain } from './credential-chain.js';

const publicFields = { id: true, public_code: true, status: true, issued_at: true, revoked_at: true,
  chain_id: true, contract_address: true, enrollment_id: true } as const;
function format<T extends { chain_id: bigint | null }>(row: T) {
  return { ...row, chain_id: row.chain_id?.toString() ?? null };
}

@Injectable()
export class CredentialsService {
  constructor(private readonly prisma: PrismaService) {}
  async issue(userId: string, enrollmentId: string) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.prisma.$transaction(async tx => {
          const enrollment = await tx.enrollment.findFirst({
            where: { id: enrollmentId, user_id: userId, status: { in: ['active', 'completed'] } },
            select: { id: true, status: true, course_id: true },
          });
          if (!enrollment) throw new NotFoundException('Không tìm thấy đăng ký khóa học.');
          const existing = await tx.credential.findUnique({ where: { enrollment_id: enrollmentId }, select: publicFields });
          if (existing) return format(existing);
          const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { display_name: true } });
          const course = await tx.course.findUniqueOrThrow({ where: { id: enrollment.course_id },
            select: { title: true, final_test_id: true, min_final_score: true } });
          const lessons = await tx.lesson.findMany({ where: { course_id: enrollment.course_id },
            select: { id: true, is_required: true } });
          const progresses = await tx.lessonProgress.findMany({ where: { enrollment_id: enrollmentId, status: 'completed' },
            select: { lesson_id: true } });
          const completed = new Set(progresses.map(p => p.lesson_id));
          const progress = progressPercent(lessons.map(l => ({
            is_required: l.is_required, completed: completed.has(l.id),
          })));
          if (progress !== 100) throw new ConflictException('Chưa hoàn thành các bài học bắt buộc.');
          let qualifyingAttemptId: string | null = null;
          if (course.final_test_id) {
            const final = await tx.attempt.findFirst({
              where: { enrollment_id: enrollmentId, user_id: userId, status: 'graded', mode: 'full',
                testVersion: { test_id: course.final_test_id }, overall_score: { not: null } },
              orderBy: [{ overall_score: 'desc' }, { graded_at: 'desc' }], select: { id: true, overall_score: true },
            });
            if (!final || !final.overall_score || final.overall_score.toNumber() < (course.min_final_score?.toNumber() ?? 0))
              throw new ConflictException('Chưa đạt điểm bài thi cuối khóa.');
            qualifyingAttemptId = final.id;
          }
          const id = randomUUID(), publicCode = randomBytes(24).toString('base64url'), now = new Date();
          const signed = signCredential({ version: 1, credentialId: id, publicCode,
            courseId: enrollment.course_id, courseTitle: course.title,
            recipientName: user.display_name, qualifyingAttemptId, issuedAt: now.toISOString() });
          const credential = await tx.credential.create({ data: {
            id, enrollment_id: enrollmentId, qualifying_attempt_id: qualifyingAttemptId, public_code: publicCode,
            status: 'pending_anchor', signed_payload: signed.signed, content_hash: signed.hash,
            signing_key_id: signed.keyId, issued_at: now,
          }, select: publicFields });
          await tx.credentialJob.create({ data: { credential_id: id, action: 'anchor',
            status: 'pending', retry_count: 0, confirmed_at: null } });
          if (enrollment.status !== 'completed') await tx.enrollment.update({
            where: { id: enrollmentId }, data: { status: 'completed', completed_at: now, updated_at: now },
          });
          return format(credential);
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 15000 });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2034'].includes(error.code)) {
          if (attempt < 2) continue;
          throw new ConflictException('Dữ liệu vừa thay đổi. Vui lòng thử lại.');
        }
        throw error;
      }
    }
  }

  async revoke(id: string, adminId: string, reason: string) {
    return this.prisma.$transaction(async tx => {
      // Serialize revocation with the worker's update that pins the destination.
      await tx.$queryRaw`SELECT id FROM credentials WHERE id = ${id}::uuid FOR UPDATE`;
      const row = await tx.credential.findUnique({ where: { id } });
      if (!row) throw new NotFoundException('Không tìm thấy giấy xác nhận.');
      const select = { id: true, status: true, revoked_at: true, revoked_by_id: true, revocation_reason: true } as const;
      if (row.status === 'revoked') return tx.credential.findUniqueOrThrow({ where: { id }, select });
      if (!['pending_anchor', 'anchored'].includes(row.status))
        throw new ConflictException('Không thể thu hồi giấy xác nhận ở trạng thái này.');
      const result = await tx.credential.update({ where: { id }, select, data: {
        status: 'revoked', revoked_at: new Date(), revoked_by_id: adminId,
        revocation_reason: reason, updated_at: new Date(),
      } });
      await tx.credentialJob.updateMany({ where: { credential_id: id, action: 'anchor',
        status: { in: ['pending', 'processing', 'submitted'] } },
        data: { status: 'cancelled', next_retry_at: null } });
      if (row.chain_id !== null && row.contract_address) {
        await tx.credentialJob.upsert({ where: { credential_id_action: { credential_id: id, action: 'revoke' } },
          create: { credential_id: id, action: 'revoke', status: 'pending', retry_count: 0, confirmed_at: null },
          update: {},
        });
      }
      return result;
    });
  }

  async mine(userId: string) {
    const rows = await this.prisma.credential.findMany({
      where: { enrollment: { user_id: userId } },
      select: {
        ...publicFields, signed_payload: true, content_hash: true, signing_key_id: true,
        enrollment: { select: { course_id: true, course: { select: {
          exam_type: { select: { code: true, name: true } },
        } } } },
      },
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
    });
    return rows.map(({ signed_payload, content_hash, signing_key_id, enrollment, ...row }) => {
      const payload = verifyCredential(signed_payload, content_hash, signing_key_id);
      const signed = payload && payload.credentialId === row.id &&
        payload.publicCode === row.public_code && payload.courseId === enrollment.course_id
        ? payload : null;
      return {
        ...format(row),
        exam_type: enrollment.course.exam_type,
        issued_at: signed?.issuedAt ?? row.issued_at,
        course_title: signed?.courseTitle ?? null,
        recipient_name: signed?.recipientName ?? null,
        signature_valid: !!signed,
      };
    });
  }
  async verify(code: string) {
    const row = await this.prisma.credential.findUnique({ where: { public_code: code }, select: {
      id: true, public_code: true, status: true, issued_at: true, revoked_at: true,
      chain_id: true, contract_address: true, signed_payload: true, content_hash: true, signing_key_id: true,
    } });
    if (!row) throw new NotFoundException('Không tìm thấy chứng chỉ.');
    const payload = verifyCredential(row.signed_payload, row.content_hash, row.signing_key_id);
    const valid = !!payload && payload.credentialId === row.id && payload.publicCode === code;
    if (!valid || !payload) return { public_code: code, signature_valid: false, valid: false, chain_status: 'not_checked', status: 'unverifiable' };
    const chainStatus = await verifyCredentialOnChain(row.chain_id, row.contract_address, row.content_hash);
    return {
      public_code: code, signature_valid: true, status: row.status, revoked: !!row.revoked_at,
      chain_status: chainStatus, valid: row.status === 'anchored' && !row.revoked_at && chainStatus === 'anchored',
      recipient_name: payload.recipientName, course_title: payload.courseTitle, issued_at: payload.issuedAt,
      content_hash: Buffer.from(row.content_hash).toString('hex'),
      chain_id: row.chain_id?.toString() ?? null, contract_address: row.contract_address,
    };
  }
}
