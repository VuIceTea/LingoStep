export { color, date } from '../exam-types/client';
import { date } from '../exam-types/client';
type TestRow = {
  id: string;
  exam_type: { id: string; code: string };
  title: string;
  slug: string;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  version_no: number | null;
  section_count: number;
  question_count: number;
};
export type Exam = TestRow & { code: string; status: 'active' | 'inactive' };
export const states = { active: 'Đang sử dụng', inactive: 'Đã lưu trữ' };
async function request<T>(payload: object, signal?: AbortSignal): Promise<T> {
  const r = await fetch('/api/auth/admin-tests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
  if (r.status === 401) location.replace('/login');
  if (!r.ok) {
    const action = 'action' in payload ? payload.action : '';
    if (r.status === 409)
      throw Error(
        action === 'archive'
          ? 'Đề đã lưu trữ hoặc đang dùng trong khóa học đã xuất bản.'
          : action === 'restore'
            ? 'Đề chưa được lưu trữ.'
            : 'Slug đã tồn tại trong kỳ thi này hoặc đề vừa thay đổi. Hãy kiểm tra lại.',
      );
    throw Error(
      r.status === 403
        ? 'Bạn cần quyền quản trị.'
        : r.status === 404
          ? 'Không tìm thấy đề thi hoặc danh mục đang hoạt động.'
          : 'Không thể xử lý yêu cầu. Hãy kiểm tra lại đề thi.',
    );
  }
  return r.json();
}
export function save(
  action: 'create' | 'edit' | 'archive' | 'restore',
  body: object,
  id?: string,
) {
  return request<{ id: string }>({ action, id, body });
}
export async function list(signal: AbortSignal) {
  const rows = new Map<string, Exam>();
  for (let page = 1; ; page++) {
    const r = await request<{ data: TestRow[]; meta: { totalPages: number } }>(
      { action: 'list', page },
      signal,
    );
    r.data.forEach((x) =>
      rows.set(x.id, {
        ...x,
        code: x.exam_type.code,
        status: x.archived_at ? 'inactive' : 'active',
      }),
    );
    if (page >= r.meta.totalPages || !r.data.length) return [...rows.values()];
  }
}
export function csv(rows: Exam[]) {
  const data = [
    ['Kỳ thi', 'Tên đề thi', 'Số phần', 'Câu hỏi', 'Trạng thái', 'Cập nhật'],
    ...rows.map((r) => [
      r.code,
      r.title,
      r.section_count,
      r.question_count,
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
  link.download = 'LingoStep-De-thi.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}
