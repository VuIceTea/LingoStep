import { z } from 'zod';

const errorSchema = z.object({
  statusCode: z.number().int(),
  message: z.union([z.string(), z.array(z.string())]),
  error: z.string().optional(),
  errorCode: z.string().optional(),
});

export function errorResponse(
  description: string,
  example: z.infer<typeof errorSchema>,
) {
  return { description, standardSchema: errorSchema.meta({ example }) };
}

export function badRequest(description: string, message: string | string[]) {
  return errorResponse(description, {
    statusCode: 400,
    error: 'Bad Request',
    message,
  });
}

export const unauthorized = errorResponse(
  'Chưa đăng nhập, access token không hợp lệ hoặc đã hết hạn.',
  {
    statusCode: 401,
    message: 'Unauthorized',
    errorCode: 'missing_credentials',
  },
);
export const forbidden = errorResponse(
  'Tài khoản không có quyền quản trị viên.',
  {
    statusCode: 403,
    error: 'Forbidden',
    message: 'Bạn không có quyền thực hiện chức năng này.',
  },
);
export const invalidId = badRequest(
  'ID loại kỳ thi phải là UUID.',
  'Validation failed (uuid is expected)',
);
