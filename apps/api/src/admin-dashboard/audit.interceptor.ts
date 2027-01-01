import {
  Injectable,
  Logger,
  HttpException,
  type NestInterceptor,
  type ExecutionContext,
  type CallHandler,
} from '@nestjs/common';
import { mergeMap, catchError } from 'rxjs';
import type { Request, Response } from 'express';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { PrismaService } from '../prisma/prisma.service.js';
const areas: Record<string, string> = {
  users: 'Tài khoản',
  courses: 'Khóa học',
  lessons: 'Bài học',
  tests: 'Đề thi',
  'exam-types': 'Danh mục kỳ thi',
  orders: 'Đơn hàng',
  vouchers: 'Mã giảm giá',
  permissions: 'Phân quyền',
  'security-policy': 'Chính sách bảo mật',
  'login-protection':'Bảo vệ đăng nhập',
  settings: 'Cài đặt',
  assignments: 'Phân công',
  enrollments: 'Ghi danh',
  credentials: 'Chứng chỉ',
  media: 'Thư viện media',
  notifications: 'Thông báo',
  attempts: 'Lượt thi',
  flashcards: 'Flashcard',
  'question-bank': 'Ngân hàng câu hỏi',
  reports: 'Báo cáo vi phạm',
};
const models: Record<string, string> = {
  users: 'user',
  courses: 'course',
  lessons: 'lesson',
  tests: 'test',
  versions: 'testVersion',
  sections: 'testSection',
  groups: 'questionGroup',
  questions: 'question',
  'exam-types': 'examType',
  orders: 'courseOrder',
  vouchers: 'voucher',
  credentials: 'credential',
  media: 'mediaAsset',
  notifications: 'notificationCampaign',
  attempts: 'attempt',
  enrollments: 'enrollment',
  'question-bank': 'bankQuestion',
  reports: 'chatReport',
};
const fields: Record<string, string> = {
  id: 'Mã dữ liệu',
  code: 'Mã',
  title: 'Tiêu đề',
  name: 'Tên',
  displayName: 'Tên hiển thị',
  display_name: 'Tên hiển thị',
  price: 'Giá',
  status: 'Trạng thái',
  published: 'Xuất bản',
  level: 'Trình độ',
  kind: 'Loại',
  value: 'Mức giảm',
  percent: 'Theo %',
  cap: 'Giảm tối đa',
  minimum: 'Đơn tối thiểu',
  quota: 'Số lượt',
  perUser: 'Lượt mỗi người',
  start: 'Bắt đầu',
  end: 'Kết thúc',
  paused: 'Tạm dừng',
  amount: 'Số tiền',
  method: 'Phương thức',
  courseId: 'Khóa học',
  roles: 'Vai trò',
  rights: 'Quyền',
  duty: 'Nhiệm vụ',
  action: 'Thao tác',
  teacher: 'Giáo viên',
  course: 'Khóa học',
  locked: 'Khóa',
  is_active: 'Hoạt động',
  revision: 'Phiên bản',
  maintenance: 'Bảo trì',
  siteName: 'Website',
  description: 'Mô tả',
};
type Data = Record<string, unknown>;
export function snapshot(data: Data) {
  const values: Record<string, string> = {};
  for (const key of Object.keys(fields)) {
    const v = data[key];
    if (v instanceof Date) values[key] = v.toISOString();
    else if (['string', 'number', 'boolean'].includes(typeof v))
      values[key] = String(v).slice(0, 500);
    else if (['roles', 'rights'].includes(key) && Array.isArray(v))
      values[key] = v
        .filter((x) => typeof x === 'string')
        .join(', ')
        .slice(0, 500);
  }
  return values;
}
export function diff(
  old: Record<string, string>,
  current: Record<string, string>,
) {
  return Object.keys(fields)
    .filter((k) => old[k] !== current[k])
    .map((k) => ({
      field: fields[k],
      before: old[k] ?? '',
      after: current[k] ?? '',
    }));
}
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private db: PrismaService) {}
  async intercept(ctx: ExecutionContext, next: CallHandler) {
    if (ctx.getType() !== 'http') return next.handle();
    const http = ctx.switchToHttp(),
      req = http.getRequest<Request & { user?: CurrentAccount }>(),
      user = req.user,
      path = req.path?.split('/admin/')[1];
    if (
      !user ||
      !path ||
      !['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) ||
      /^(preview|validate|simulate)$/.test(path.split('/').at(-1) ?? '')
    )
      return next.handle();
    const body: Data = req.body ?? {},
      parts = path.split('/'),
      area = parts[0],
      model =
        models[
          parts
            .slice()
            .reverse()
            .find((k) => Object.hasOwn(models, k)) ?? ''
        ];
    const uuid = (x: unknown) =>
      typeof x === 'string' &&
      /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(x)
        ? x
        : '';
    const id =
      uuid(body.id) ||
      (models[parts.at(-1) ?? ''] && req.method === 'POST'
        ? ''
        : parts.slice().reverse().find(uuid)) ||
      '';
    const read = async (key: string) => {
      try {
        if(area==='security-policy'){const rule=await this.db.securityPolicy.findUniqueOrThrow({where:{id:1}});return snapshot({...rule,roles:rule.roles.join(', ')})}
        if (area === 'settings') {
          const s = await this.db.websiteSettings.findFirst();
          return snapshot({ ...(s?.settings as Data), revision: s?.revision });
        }
        if (area === 'permissions') {
          const p = await this.db.permissionRevision.findFirst({
            orderBy: { id: 'desc' },
          });
          return snapshot({ revision: p?.id });
        }
        if (model && key) {
          const table = (
            this.db as unknown as Record<
              string,
              { findUnique(q: { where: { id: string } }): Promise<Data | null> }
            >
          )[model];
          const row = await table.findUnique({ where: { id: key } });
          return row ? snapshot(row) : undefined;
        }
      } catch {
        Logger.warn('Không đọc được dữ liệu đối chiếu', 'Audit');
      }
      return undefined;
    };
    const before = await read(id);
    const save = async (
      result: Data | undefined,
      status: number,
      success: boolean,
    ) => {
      try {
        const key = uuid(result?.id) || id,
          after = success ? await read(key) : undefined;
        const kind = String(body.action ?? body.kind ?? parts.at(-1)),
          action =
            req.method === 'DELETE' || ['remove', 'delete'].includes(kind)
              ? 'Xóa'
              : req.method === 'POST' &&
                  !before &&
                  !id && !['permissions','settings'].includes(area) &&
                  ![
                    'save',
                    'paid',
                    'failed',
                    'refund',
                    'lock',
                    'unlock',
                    'revoke',
                  ].includes(kind)
                ? 'Thêm mới'
                : 'Chỉnh sửa';
        const info = after ?? before ?? snapshot(result ?? {}),
          resource = key || path.slice(0, 200);
        await this.db.adminAudit.create({
          data: {
            actorId: user.id,
            actor: user.displayName,
            email: user.email,
            role: user.roles.join(', '),
            area: areas[area] ?? area,
            action,
            target:
              info.title ||
              info.code ||
              info.name ||
              info.display_name ||
              info.displayName ||
              path,
            resource,
            success,
            status,
            ip: req.ip ?? '',
            agent: (req.get('user-agent') ?? '').slice(0, 180),
            changes: !success
              ? []
              : after || action === 'Xóa'
                ? diff(before ?? {}, after ?? {})
                : action === 'Thêm mới'
                  ? diff({}, info)
                  : [],
          },
        });
      } catch {
        Logger.error('Không ghi được nhật ký quản trị', 'Audit');
      }
    };
    return next.handle().pipe(
      mergeMap(async (result) => {
        await save(result, http.getResponse<Response>().statusCode, true);
        return result;
      }),
      catchError(async (err: unknown) => {
        await save(
          undefined,
          err instanceof HttpException ? err.getStatus() : 500,
          false,
        );
        throw err;
      }),
    );
  }
}
