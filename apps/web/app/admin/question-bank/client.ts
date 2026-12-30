import type { Question } from '../tests/[id]/client';
export type Row = {
  id: number;
  exam_type_id: string;
  exam_type: { code: string; status: string };
  skill: string;
  difficulty: string;
  content: Question;
  revision: number;
};
export type List = {
  total: number;
  stats: Record<string, number>;
  data: Row[];
};
export const skills: Record<string, string> = {
  listening: 'Nghe',
  reading: 'Đọc',
  writing: 'Viết',
  speaking: 'Nói',
  grammar: 'Ngữ pháp',
  vocabulary: 'Từ vựng',
};
export const kinds: Record<string, string> = {
  single: 'Một đáp án',
  multiple: 'Nhiều đáp án',
  fill_blank: 'Điền từ',
  essay: 'Tự luận',
};
export const levels: Record<string, string> = {
  easy: 'Cơ bản',
  medium: 'Trung bình',
  hard: 'Nâng cao',
};
export const code = (id: number) => 'CH-' + String(id).padStart(4, '0');
export async function request<T>(
  body?: object,
  query = '',
  signal?: AbortSignal,
): Promise<T> {
  const res = await fetch('/api/auth/admin-bank' + query, {
    method: body ? 'POST' : 'GET',
    body: body ? JSON.stringify(body) : undefined,
    headers: { 'Content-Type': 'application/json' },
    signal,
    cache: 'no-store',
  });
  if (res.status === 401) location.replace('/login');
  if (res.status === 400) {
    const data = await res.json().catch(() => null);
    if (
      typeof data?.message === 'string' &&
      data.message.startsWith('Không đủ cách đảo')
    )
      throw Error(data.message);
  }
  if (!res.ok)
    throw Error(
      res.status === 403
        ? 'Cần quyền quản trị.'
        : res.status === 409
          ? 'Câu hỏi hoặc kỳ thi đã thay đổi. Tải lại danh sách và chọn lại câu hỏi.'
          : res.status === 400
            ? 'Kiểm tra dữ liệu nhập và kỳ thi.'
            : res.status === 413
              ? 'Nội dung quá dài.'
              : 'Không thể kết nối ngân hàng câu hỏi.',
    );
  return res.json();
}
