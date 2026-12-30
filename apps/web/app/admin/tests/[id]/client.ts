export type Question = {
  id?: string;
  text: string;
  answers: string[];
  kind: 'single' | 'multiple' | 'essay' | 'fill_blank';
  correct: number | number[] | null;
  why: string;
  points: number;
  image: string | null;
};
export type Group = {
  id?: string;
  name: string;
  audio: string | null;
  qs: Question[];
};
export type Part = {
  id?: string;
  name: string;
  skill: string;
  manual?: boolean;
  groups: Group[];
};
export type Structure = {
  title: string;
  archived: boolean;
  supported: boolean;
  versions: { id: string; status: string; version_no: number }[];
  versionId: string | null;
  revision: string | null;
  seconds: number;
  parts: Part[];
};
export const count = (p: Part) => p.groups.reduce((n, g) => n + g.qs.length, 0);
export const question = (): Question => ({
  text: '',
  answers: ['', '', '', ''],
  kind: 'single',
  correct: -1,
  why: '',
  points: 1,
  image: null,
});
export async function request<T>(
  id: string,
  action: 'load' | 'save' | 'publish',
  versionId?: string | null,
  body?: object,
): Promise<T> {
  const res = await fetch('/api/auth/admin-structure', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, action, versionId, body }),
  });
  if (res.status === 401) location.replace('/login');
  if (!res.ok)
    throw Error(
      res.status === 403
        ? 'Cần quyền quản trị.'
        : res.status === 413
          ? 'Nội dung đề vượt giới hạn máy chủ.'
          : res.status === 409
            ? action === 'publish'
              ? 'Không thể xuất bản. Kiểm tra danh mục, nội dung và học liệu.'
              : 'Bản nháp đã thay đổi hoặc bị khóa. Hãy tải lại trước khi sửa.'
            : res.status === 400
              ? 'Kiểm tra dữ liệu câu hỏi và học liệu.'
              : 'Không thể xử lý đề thi. Vui lòng thử lại.',
    );
  return res.json();
}
