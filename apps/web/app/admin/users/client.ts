export const roles = {
  student: 'Học viên',
  teacher: 'Giảng viên',
  admin: 'Quản trị viên',
};
export type Role = keyof typeof roles;
export const statuses = {
  active: 'Hoạt động',
  pending: 'Chờ xác minh',
  locked: 'Đã khóa',
};
export const state = (u: Account) =>
  u.locked ? 'locked' : u.verified ? 'active' : 'pending';
export type Account = {
  id: string;
  code: string;
  name: string;
  email: string;
  roles: Role[];
  locked: boolean;
  verified: boolean;
  created: string;
  last: string | null;
  courses: number;
  tests: number;
  reason: string | null;
  social: boolean;
};
export type List = {
  me: string;
  counts: {
    all: number;
    active: number;
    pending: number;
    locked: number;
    total: number;
  };
  items: Account[];
};
export const date = (iso: string) =>
  new Date(iso).toLocaleDateString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
export async function users<T = List>(
  query: string,
  method = 'GET',
  body?: object,
  id?: string,
  signal?: AbortSignal,
): Promise<T> {
  const r = await fetch('/api/auth/admin-users?' + query, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ method, id, body }),
  });
  if (r.status === 401) location.replace('/login');
  if (!r.ok)
    throw Error(
      r.status === 403
        ? 'Bạn không có quyền thực hiện thao tác này.'
        : r.status === 409
          ? 'Email đã tồn tại hoặc trạng thái tài khoản đã thay đổi.'
          : r.status === 400
            ? 'Vui lòng kiểm tra lại các trường đã nhập.'
            : r.status === 429
              ? 'Thao tác quá nhanh. Vui lòng thử lại sau.'
              : 'Không thể xử lý yêu cầu. Vui lòng thử lại.',
    );
  return r.json();
}
export async function exportUsers(query: string) {
  const rows = [
    [
      'Mã tài khoản',
      'Họ tên',
      'Email',
      'Vai trò',
      'Trạng thái',
      'Xác minh email',
      'Ngày tham gia',
      'Đăng nhập cuối',
    ],
  ];
  const params = new URLSearchParams(query);
  params.set('size', '500');
  const seen = new Set<string>();
  for (let page = 1; ; page++) {
    params.set('page', String(page));
    const { items, counts } = await users(params.toString());
    for (const u of items)
      if (!seen.has(u.id)) {
        seen.add(u.id);
        rows.push([
          u.code,
          u.name,
          u.email,
          u.roles.map((r) => roles[r]).join(', '),
          statuses[state(u)],
          u.verified ? 'Có' : 'Không',
          date(u.created),
          u.last ? date(u.last) : '',
        ]);
      }
    if (page * 500 >= counts.total || !items.length) break;
  }
  const csv = rows
    .map((row) =>
      row
        .map(
          (s) =>
            '"' +
            (/^[\s\uFEFF]*[=+@-]/.test(s) ? "'" : '') +
            s.replaceAll('"', '""') +
            '"',
        )
        .join(','),
    )
    .join('\r\n');
  const href = URL.createObjectURL(
    new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }),
  );
  const a = document.createElement('a');
  a.href = href;
  a.download = 'LingoStep-Tai-khoan.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 2000);
}
