import type { State } from '../../client';
export type Doc = { id: string; name: string; size: number };
export type Lesson = {
  id: string;
  title: string;
  content_md: string;
  position: number;
  is_required: boolean;
  updated_at: string;
  media_id: string | null;
  media: { duration_ms: number | null; kind: string } | null;
  documents: Doc[];
};
export type Data = {
  title: string;
  cover: string | null;
  status: State;
  _count: { enrollments: number };
  lessions: Lesson[];
};
export const num = (i: number) => String(i).padStart(2, '0');
export const size = (n: number) =>
  n < 1048576 ? Math.ceil(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
export const duration = (l: Lesson) => {
  const t = Math.round((l.media?.duration_ms || 0) / 1000);
  return t
    ? num(Math.floor(t / 60)) + ':' + num(t % 60)
    : l.media?.kind === 'video'
      ? 'Video'
      : l.media?.kind === 'audio'
        ? 'Audio'
        : 'Ảnh';
};
async function response(
  course: string,
  action: string,
  id = '',
  body?: FormData | object,
  doc = '',
): Promise<Response> {
  const form = body instanceof FormData;
  const r = await fetch(
    '/api/auth/lessons?' + new URLSearchParams({ course, action, id, doc }),
    {
      method: 'POST',
      body: form ? body : JSON.stringify(body),
      headers: form ? {} : { 'Content-Type': 'application/json' },
    },
  );
  if (r.status === 401) location.replace('/login');
  if (!r.ok)
    throw Error(
      r.status === 403
        ? 'Bạn không có quyền truy cập.'
        : r.status === 409
          ? action === 'remove'
            ? 'Không thể xóa bài đã có tiến độ hoặc bài cuối của khóa học đang xuất bản.'
            : 'Nội dung đã thay đổi. Tải lại trang và thử lại.'
          : r.status === 413
            ? 'Tệp vượt giới hạn dung lượng.'
            : r.status === 404
              ? 'Không tìm thấy nội dung.'
              : r.status === 400
                ? action === 'video'
                  ? 'Video phải là MP4 H.264 hợp lệ.'
                  : 'Kiểm tra nội dung và định dạng tài liệu.'
                : 'Không thể xử lý. Kiểm tra kết nối và kho media.',
    );
  return r
}
export async function send<T>(course:string,action:string,id='',body?:object):Promise<T>{
 return (await response(course,action,id,body)).json()
}
export async function downloadDoc(course: string, id: string, d: Doc) {
  const blob = await (await response(course,'download',id,undefined,d.id)).blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = d.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
