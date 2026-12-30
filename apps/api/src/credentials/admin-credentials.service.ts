import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CredentialsService } from './credentials.service.js';
import { verifyCredential } from './credential-signing.js';
import { credentialChainEnabled } from './credential-chain.js';
import type {
  CredentialFilters,
  Eligible,
} from './dto/admin-credential.dto.js';
import type { Prisma } from '../generated/prisma/client.js';
type Where = Prisma.CredentialWhereInput;
const job = (action: string, status?: string): Where => ({
  credentialJobs: { some: { action, status } },
});
const chains: Record<NonNullable<CredentialFilters['chain']>, Where> = {
  anchored: { status: 'anchored' },
  pending: { status: 'pending_anchor', NOT: job('anchor', 'failed') },
  failed: {
    OR: [
      { status: 'pending_anchor', ...job('anchor', 'failed') },
      { status: 'revoked', ...job('revoke', 'failed') },
    ],
  },
  revoked: { status: 'revoked', ...job('revoke', 'confirmed') },
  revoking: {
    status: 'revoked',
    ...job('revoke'),
    NOT: [job('revoke', 'confirmed'), job('revoke', 'failed')],
  },
  unrecorded: { status: 'revoked', NOT: job('revoke') },
};
const include = {
  enrollment: {
    select: {
      course_id: true,
      user: { select: { display_name: true, email: true } },
      course: { select: { title: true } },
    },
  },
  revoker: { select: { display_name: true } },
  credentialJobs: {
    select: {
      action: true,
      status: true,
      tx_hash: true,
      confirmed_at: true,
      next_retry_at: true,
      retry_count: true,
    },
  },
} as const;
function present(r: Prisma.CredentialGetPayload<{ include: typeof include }>) {
  const signed = verifyCredential(
    r.signed_payload,
    r.content_hash,
    r.signing_key_id,
  );
  const valid =
    signed &&
    signed.credentialId === r.id &&
    signed.publicCode === r.public_code &&
    signed.courseId === r.enrollment.course_id
      ? signed
      : null;
  const revoked = r.status === 'revoked';
  const current = r.credentialJobs.find(
    (j) => j.action === (revoked ? 'revoke' : 'anchor'),
  );
  const chain = revoked
    ? !current
      ? 'unrecorded'
      : current.status === 'confirmed'
        ? 'revoked'
        : current.status === 'failed'
          ? 'failed'
          : 'revoking'
    : r.status === 'anchored'
      ? 'anchored'
      : current?.status === 'failed'
        ? 'failed'
        : 'pending';
  return {
    id: r.id,
    code: r.public_code,
    name: valid?.recipientName ?? r.enrollment.user.display_name,
    email: r.enrollment.user.email,
    course: valid?.courseTitle ?? r.enrollment.course.title,
    date: valid?.issuedAt ?? r.issued_at,
    revoked,
    revokedAt: r.revoked_at,
    reason: r.revocation_reason,
    revoker: r.revoker?.display_name,
    signature: !!valid,
    chain,
    jobs: r.credentialJobs,
    chainId: r.chain_id?.toString() ?? null,
    contract: r.contract_address,
    hash: Buffer.from(r.content_hash).toString('hex'),
  };
}
@Injectable()
export class AdminCredentialsService {
  constructor(
    private db: PrismaService,
    private credentials: CredentialsService,
  ) {}
  async issue(id: string) {
    const e = await this.db.enrollment.findUnique({
      where: { id },
      select: { user_id: true },
    });
    if (!e) throw new NotFoundException();
    const result = await this.credentials.issue(e.user_id, id);
    return this.detail(result.id);
  }
  async detail(id: string) {
    const row = await this.db.credential.findUnique({ where: { id }, include });
    if (!row) throw new NotFoundException();
    return present(row);
  }
  async lookup(code: string) {
    const result = await this.credentials.verify(code);
    const row = await this.db.credential.findUnique({
      where: { public_code: code },
      include,
    });
    if (!row) throw new NotFoundException();
    const item = present(row);
    return {
      item,
      live: result.chain_status,
      valid: item.signature && !item.revoked && result.valid,
      enabled: credentialChainEnabled(),
    };
  }
  async list({ page, course, status, chain, search }: CredentialFilters) {
    const contains = {
      contains: search?.replace(/[\\%_]/g, (c) => '\\' + c),
      mode: 'insensitive' as const,
    };
    const where: Where = {
      AND: [
        {
          enrollment: { course_id: course },
          status:
            status === 'revoked'
              ? 'revoked'
              : status === 'issued'
                ? { not: 'revoked' }
                : undefined,
        },
        chain ? chains[chain] : {},
        search
          ? {
              OR: [
                { public_code: contains },
                { enrollment: { user: { display_name: contains } } },
                { enrollment: { user: { email: contains } } },
              ],
            }
          : {},
      ],
    };
    const c = this.db.credential;
    const [rows, total, all, anchored, pending, revoked, courses] =
      await this.db.$transaction(
        [
          c.findMany({
            where,
            include,
            orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
            take: 6,
            skip: (page - 1) * 6,
          }),
          c.count({ where }),
          c.count(),
          c.count({ where: chains.anchored }),
          c.count({ where: chains.pending }),
          c.count({ where: { status: 'revoked' } }),
          this.db.enrollment.findMany({
            where: { credentials: { some: {} } },
            distinct: ['course_id'],
            select: { course_id: true, course: { select: { title: true } } },
          }),
        ],
        { isolationLevel: 'RepeatableRead' },
      );
    return {
      rows: rows.map(present),
      total,
      stats: [all, anchored, pending, revoked],
      courses: Object.fromEntries(
        courses.map((e) => [e.course_id, e.course.title]),
      ),
    };
  }
  eligible() {
    return this.db.$queryRaw<Eligible[]>`
SELECT e.id,u.display_name AS name,u.email,c.title AS course,(c.final_test_id IS NOT NULL) AS final
FROM enrollments e JOIN users u ON u.id=e.user_id JOIN courses c ON c.id=e.course_id
WHERE e.status IN ('active','completed') AND NOT EXISTS (SELECT 1 FROM credentials cr WHERE cr.enrollment_id=e.id)
AND EXISTS (SELECT 1 FROM lessons l WHERE l.course_id=e.course_id)
AND NOT EXISTS (SELECT 1 FROM lessons l WHERE l.course_id=e.course_id
 AND (l.is_required OR NOT EXISTS(SELECT 1 FROM lessons req WHERE req.course_id=e.course_id AND req.is_required))
 AND NOT EXISTS(SELECT 1 FROM lesson_progress p WHERE p.enrollment_id=e.id AND p.lesson_id=l.id AND p.status='completed'))
AND (c.final_test_id IS NULL OR EXISTS(SELECT 1 FROM attempts a JOIN test_versions v ON v.id=a.test_version_id
 WHERE a.enrollment_id=e.id AND a.user_id=e.user_id AND a.status='graded' AND a.mode='full' AND v.test_id=c.final_test_id AND a.overall_score>=COALESCE(c.min_final_score,0)))
ORDER BY u.display_name,c.title,e.id`;
  }
}
