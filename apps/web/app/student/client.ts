export type Account = {
  displayName: string;
  avatar?: string | null;
  email: string;
  emailVerified: boolean;
  roles: string[];
};
export async function loadAccount(): Promise<Account | null> {
  const response = await fetch('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!response.ok) return null;
  const data: Account | null = await response.json();
  if (
    !data ||
    !Array.isArray(data.roles) ||
    !data.roles.every((role) => typeof role === 'string') ||
    typeof data.displayName !== 'string' ||
    typeof data.email !== 'string'
  )
    return null;
  return data;
}
export type Lesson = {
  id: string;
  title: string;
  position: number;
  is_required: boolean;
};
export type Course = {
  cover?:string|null;
  course_id: string;
  title: string;
  exam: string;
  progress_percent: number;
  total: number;
  completed: number;
  resume_lesson: Lesson | null;
  duration: number | null;
  last_viewed: unknown;
};
export type Attempt = {
  id: string;
  title: string;
  date: string;
  seconds: number;
  score: string | null;
};
export type HomeData = {
  today: string;
  days: string[];
  minutes: number;
  goal: number;
  streak: number;
  due: number;
  history: Attempt[];
  recent_courses: Course[];
  total_courses: number;
};
export type News = {
  unread: number;
  items: { type?: string; data?: {owner?:string; key?:string; code?:string; tier?:number; name?:string; level?:number}; id: string; title: string; body: string; read_at: string | null }[];
};
export async function request<T = unknown>(
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<T> {
  const r = await fetch('/api/auth/student', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path, method, body }),
  });
  if (r.status === 401) {
    location.replace('/login');
    throw new Error('Phiên đăng nhập đã hết hạn.');
  }
  if(r.status===503&&path==='payments/vnpay/checkout')throw Error('VNPay Sandbox chưa được cấu hình hoặc tạm ngừng.');
  if(r.status===409&&path.endsWith('/report'))throw new Error('Báo cáo này đang chờ quản trị viên xử lý.')
  if (!r.ok)
    throw new Error(
      r.status === 429
        ? 'Bạn thao tác quá nhanh. Vui lòng thử lại sau.'
        : r.status === 409
          ? path.startsWith('me/groups') ? 'Thành viên hoặc lời mời đã thay đổi.' : 'Dữ liệu đã thay đổi hoặc bạn đã đăng ký khóa học này.'
          : r.status === 404
            ? 'Không tìm thấy nội dung.'
            : r.status === 403
              ? 'Bạn chưa có quyền truy cập nội dung này.'
              : r.status === 400
                ? 'Thông tin chưa hợp lệ hoặc liên kết đã hết hạn.'
                : 'Không kết nối được dịch vụ. Vui lòng thử lại.',
    );
  const result = await r.json();
  if (Array.isArray(result?.newTitles) && result.newTitles.length) {
    window.dispatchEvent(new CustomEvent('titles-unlocked', { detail: result.newTitles }));
    window.dispatchEvent(new Event('notifications-changed'));
  }
  if (result?.questXP > 0) {
    window.dispatchEvent(new CustomEvent('quest-xp', { detail: result.questXP }));
  }
  if (result?.levelUp && Number.isInteger(result.progress?.level)) {
    window.dispatchEvent(new CustomEvent('level-up', { detail: result.progress.level }));
  }
  if (Array.isArray(result?.unlocked) && result.unlocked.length) {
    window.dispatchEvent(new CustomEvent('badges-unlocked', { detail: result.unlocked }));
    window.dispatchEvent(new Event('notifications-changed'));
  }
  return result;
}

export function enterRoom(action: string) {
  const [mode, course, lesson] = action.split(':');
  if ((mode !== 'course' && mode !== 'lesson') || !course) return false;
  location.assign(
    '/learn/' +
      encodeURIComponent(course) +
      (lesson ? '?lesson=' + encodeURIComponent(lesson) : ''),
  );
  return true;
}

export function discussionUrl(n: {type?:string;data?:{owner?:string;key?:string}}) {
  const {owner,key} = n.data ?? {};
  if(n.type==='support'&&key&&/^\d+$/.test(key))return '/support?ticket='+key;
  return (n.type==='feed_comment'||n.type==='feed_reply') && owner && key &&
    /^[a-f0-9-]{36}$/.test(owner) && /^(badge|level|course|cards|tests|xp):[a-z0-9-]+$/.test(key)
    ? '/learning-profile/feed#discussion/'+owner+'/'+key : null;
}
