export const names = {
  video: 'Video',
  image: 'Hình ảnh',
  audio: 'Âm thanh',
  document: 'Tài liệu',
};
export type Kind = keyof typeof names;
export const kinds = Object.keys(names) as Kind[];
export const symbols = {
  video: 'video',
  image: 'media',
  audio: 'sound',
  document: 'paper',
} as const;
export type Asset = {
  id: string;
  filename: string | null;
  object_key: string;
  kind: Kind;
  size_bytes: number;
  duration_ms: number | null;
  created_at: string;
  usage: Record<string, number>;
  status: string;
};
export const title = (a: Asset) =>
  a.filename || a.object_key.split('/').pop() || a.id;
export const used = (a: Asset) =>
  Object.values(a.usage).reduce((s, v) => s + v, 0);
export const size = (v: number) => {
  const i = v < 1048576 ? 1 : v < 1073741824 ? 2 : 3;
  return (
    (v / 1024 ** i).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) +
    ' ' +
    ['', 'KB', 'MB', 'GB'][i]
  );
};
export const date = (a: Asset) =>
  new Date(a.created_at).toLocaleDateString('vi-VN');
export const href = (id: string) => '/api/auth/admin-media?id=' + id;
export async function call<T>(
  action: string,
  id = '',
  body?: object,
  signal?: AbortSignal,
): Promise<T> {
  const r = await fetch(href(id) + '&action=' + action, {
    method: 'POST',
    signal,
    body: body instanceof FormData ? body : JSON.stringify(body),
  });
  if (r.status === 401) location.replace('/login');
  if (!r.ok)
    throw Error(
      r.status === 403
        ? 'Bạn cần quyền quản trị.'
        : r.status === 409
          ? 'Tệp đang được sử dụng hoặc dữ liệu bài học đã thay đổi. Hãy kiểm tra lại.'
          : r.status === 413
            ? 'Tệp vượt giới hạn dung lượng.'
            : r.status === 400
              ? 'Tệp hoặc dữ liệu không hợp lệ.'
              : r.status === 404
                ? 'Không tìm thấy nội dung.'
                : r.status === 429
                  ? 'Vui lòng thử lại sau.'
                  : 'Không xử lý được yêu cầu. Kiểm tra kết nối và kho media.',
    );
  return r.json();
}
export async function assets(signal: AbortSignal) {
  const rows = new Map<string, Asset>();
  for (let i = 1; ; i++) {
    const { data, meta } = await call<{
      data: Asset[];
      meta: { totalPages: number };
    }>('list', String(i), undefined, signal);
    data.forEach((a) => rows.set(a.id, a));
    if (!data.length || i >= meta.totalPages) return [...rows.values()];
  }
}
export function uploadType(f: File) {
  const ext = f.name.split('.').pop()?.toLowerCase() || '';
  const rule = (
    [
      ['images', 5, ['png', 'jpeg', 'jpg', 'webp']],
      ['audio', 50, ['mp3', 'wav']],
      ['videos', 500, ['mp4']],
      ['documents', 10, ['pdf', 'docx', 'pptx', 'xlsx']],
    ] as [string, number, string[]][]
  ).find((r) => r[2].includes(ext));
  if (!rule || !f.size || f.name.length > 180)
    throw Error('Tên tệp hoặc định dạng không hợp lệ.');
  if (f.size > rule[1] * 1048576)
    throw Error('Dung lượng tối đa ' + rule[1] + ' MB.');
  return rule[0];
}
