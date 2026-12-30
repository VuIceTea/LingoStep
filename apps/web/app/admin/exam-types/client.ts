export type Exam = {
  id: string;
  code: string;
  name: string;
  status: 'active' | 'inactive';
  created_at: string;
  updated_at: string;
  _count: { courses: number; tests: number };
};
export const states = { active: 'Đang hoạt động', inactive: 'Tạm ngưng' };
export const palette = [
  ['headset', '#007e65', '#dcf7ee'],
  ['book', '#7650d7', '#f0eaff'],
  ['cap', '#2872c9', '#e5f2ff'],
  ['globe', '#ca680f', '#fff0da'],
  ['mic', '#c33968', '#ffe9f1'],
  ['award', '#267687', '#def3f8'],
] as const;
export function color(code: string) {
  const index = ['TOEIC', 'IELTS', 'VSTEP', 'TOEFL', 'PTE', 'B2'].findIndex(
    (c) => code.startsWith(c),
  );
  return palette[
    index < 0
      ? [...code].reduce((s, k) => s + k.charCodeAt(0), 0) % palette.length
      : index
  ];
}
async function request<T>(payload: object, signal?: AbortSignal): Promise<T> {
  const r = await fetch('/api/auth/admin-exam-types', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
  if (r.status === 401) location.replace('/login');
  if (!r.ok)
    throw Error(
      r.status === 409
        ? 'Mã kỳ thi đã tồn tại.'
        : r.status === 403
          ? 'Bạn cần quyền quản trị.'
          : r.status === 404
            ? 'Danh mục không còn tồn tại. Hãy tải lại trang.'
            : r.status === 400
              ? 'Vui lòng kiểm tra mã và tên kỳ thi.'
              : 'Không thể xử lý yêu cầu. Vui lòng thử lại.',
    );
  return r.json();
}
export function save(
  action: 'create' | 'edit' | 'status',
  body: object,
  id?: string,
) {
  return request<{ id: string }>({ action, id, body });
}
export async function list(signal: AbortSignal) {
  const rows = new Map<string, Exam>();
  for (let page = 1; ; page++) {
    const r = await request<{ data: Exam[]; meta: { totalPages: number } }>(
      { action: 'list', page },
      signal,
    );
    r.data.forEach((x) => rows.set(x.id, x));
    if (page >= r.meta.totalPages || !r.data.length) return [...rows.values()];
  }
}
export function csv(rows: Exam[]) {
  const data = [
    ['Mã', 'Tên kỳ thi', 'Khóa học', 'Đề thi', 'Trạng thái', 'Cập nhật'],
    ...rows.map((r) => [
      r.code,
      r.name,
      r._count.courses,
      r._count.tests,
      states[r.status],
      date(r.updated_at),
    ]),
  ];
  const text = data
    .map((row) =>
      row
        .map(
          (v) =>
            '"' +
            (/^[\s]*[=+@-]/.test(String(v)) ? "'" : '') +
            String(v).replaceAll('"', '""') +
            '"',
        )
        .join(','),
    )
    .join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' }),
  );
  link.download = 'LingoStep-Danh-muc-ky-thi.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}
export const date = (iso: string) =>
  new Date(iso).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  });
