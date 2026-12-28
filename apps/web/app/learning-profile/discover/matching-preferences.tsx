import { useState, useEffect } from 'react';
import { request } from '../../student/client';
const endpoint = 'me/follows/matching';
const goals = {
  ielts: 'Luyện thi IELTS',
  toeic: 'Luyện thi TOEIC',
  conversation: 'Giao tiếp',
  work: 'Tiếng Anh công việc',
  academic: 'Tiếng Anh học thuật',
};
type Preferences = {
  learning_goal: string | null;
  english_level: string | null;
  share_matching: boolean;
};

export default function MatchingPreferences({ saved }: { saved: () => void }) {
  const [data, set] = useState<Preferences>(),
    [busy, setBusy] = useState(false),
    [error, warn] = useState(''),
    [done, confirm] = useState(false),
    [retry, load] = useState(0);
  useEffect(() => {
    let live = true;
    request<Preferences>(endpoint)
      .then((r) => {
        if (live) {
          set(r);
          warn('');
        }
      })
      .catch(() => {
        if (live) warn('Không tải được tùy chọn.');
      });
    return () => {
      live = false;
    };
  }, [retry]);
  async function save() {
    if (!data || busy) return;
    setBusy(true);
    warn('');
    confirm(false);
    try {
      set(await request<Preferences>(endpoint, 'PUT', data));
      saved();
      confirm(true);
    } catch {
      warn('Không lưu được tùy chọn. Vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="matching48">
      <summary>
        Gợi ý bạn học <span>Tùy chỉnh</span>
      </summary>
      <p>
        Chế độ Đề xuất ưu tiên học viên có nhiều điểm chung nhất với bạn. Khóa
        đang học được đối chiếu tự động.
      </p>
      {data && (
        <fieldset disabled={busy} onChange={() => confirm(false)}>
          <label>
            Mục tiêu học
            <select
              value={data.learning_goal ?? ''}
              onChange={(e) =>
                set({ ...data, learning_goal: e.target.value || null })
              }
            >
              <option value="">Chưa chọn</option>
              {Object.entries(goals).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Trình độ tiếng Anh tự đánh giá
            <select
              value={data.english_level ?? ''}
              onChange={(e) =>
                set({ ...data, english_level: e.target.value || null })
              }
            >
              <option value="">Chưa chọn</option>
              {['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={data.share_matching}
              onChange={(e) =>
                set({ ...data, share_matching: e.target.checked })
              }
            />{' '}
            Khi hồ sơ công khai, cho phép người khác thấy nếu chúng tôi có cùng
            mục tiêu, trình độ hoặc khóa đang học.
          </label>
          <button className="btn" onClick={save}>
            {busy ? 'Đang lưu…' : 'Lưu tùy chọn'}
          </button>
          {done && <span role="status">Đã lưu tùy chọn.</span>}
        </fieldset>
      )}
      {error && (
        <p role="alert">
          {error}{' '}
          {!data && <button onClick={() => load((n) => n + 1)}>Thử lại</button>}
        </p>
      )}
    </details>
  );
}
