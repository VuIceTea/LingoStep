export const labels = {
  published: 'Đã xuất bản',
  draft: 'Bản nháp',
  archived: 'Đã lưu trữ',
};
export const levels = ['Chưa đặt', 'Cơ bản', 'Trung bình', 'Nâng cao'];
export const covers = [
  'listening',
  'writing',
  'foundation',
  'essay',
  'office',
  'flashcard',
  'campus',
  'login',
];
export type State = keyof typeof labels;
export type Exam = { id: string; code: string; name: string };
export type Course = {
  id: string;
  title: string;
  slug: string;
  description: string;
  exam_type: Exam;
  status: State;
  price: number | null;
  level: number | null;
  cover: string | null;
  _count: { lessions: number; enrollments: number };
};
export const price = (n: number | null) =>
  n === null ? 'Chưa đặt' : n ? n.toLocaleString('vi-VN') + ' ₫' : 'Miễn phí';
export const img = (name?: string | null) =>
  '/home/' + (name || 'foundation') + '.webp';
export const norm = (v: string) =>
  v
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('đ', 'd');
export async function request<T>(
  action: string,
  body?: object,
  id?: string,
  page?: number,
  signal?: AbortSignal,
): Promise<T> {
  const upload = body instanceof FormData;
  const res = await fetch('/api/auth/admin-courses', {
    method: 'POST',
    signal,
    headers: upload ? {} : { 'Content-Type': 'application/json' },
    body: upload ? body : JSON.stringify({ action, body, id, page }),
  });
  if (res.status === 401) location.replace('/login');
  if (!res.ok)
    throw Error(
      res.status === 403
        ? 'Bạn cần quyền quản trị.'
        : res.status === 413
          ? 'Ảnh vượt quá 5 MB.'
          : res.status === 409
            ? action === 'state'
              ? 'Kiểm tra trạng thái, loại kỳ thi và bài học trước khi chuyển.'
              : 'Đường dẫn khóa học đã tồn tại.'
            : upload
              ? 'Không thể tải ảnh. Kiểm tra định dạng và kho media.'
              : 'Không xử lý được yêu cầu. Kiểm tra dữ liệu và thử lại.',
    );
  return res.json();
}
export async function list(signal: AbortSignal) {
  const all: Course[] = [];
  for (let page = 1; ; page++) {
    const r = await request<{ data: Course[]; meta: { totalPages: number } }>(
      'list',
      undefined,
      undefined,
      page,
      signal,
    );
    all.push(...r.data);
    if (page >= r.meta.totalPages || !r.data.length) return all;
  }
}
export function download(rows: Course[]) {
  const csv = [
    ['Khóa học', 'Danh mục', 'Trình độ', 'Học phí', 'Học viên', 'Trạng thái'],
    ...rows.map((c) => [
      c.title,
      c.exam_type.code,
      levels[c.level || 0],
      String(c.price ?? ''),
      String(c._count.enrollments),
      labels[c.status],
    ]),
  ]
    .map((row) =>
      row
        .map(
          (s) =>
            '"' +
            (/^[\s]*[=+@-]/.test(s) ? "'" : '') +
            s.replaceAll('"', '""') +
            '"',
        )
        .join(','),
    )
    .join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }),
  );
  a.download = 'LingoStep-Khoa-hoc.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
