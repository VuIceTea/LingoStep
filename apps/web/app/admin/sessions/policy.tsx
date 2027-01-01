'use client';
import { useState, useEffect } from 'react';
import { Icon } from '../icons';
import './policy.css';
type Rule = {
  roles: string[];
  threshold: number;
  lockThreshold: number;
  lockMinutes: number;
  ip: boolean;
  device: boolean;
  failures: boolean;
};
async function request(data: object) {
  const r = await fetch('/api/auth/security-policy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!r.ok)
    throw Error(
      r.status === 400
        ? 'Kiểm tra mật khẩu và bật 2FA cho chính bạn trước khi bắt buộc vai trò của mình.'
        : 'Không thể cập nhật chính sách. Hãy kiểm tra kết nối và cấu hình MFA_KEY.',
    );
  const { roles, threshold, ip, device, failures, lockMinutes, lockThreshold } =
    await r.json();
  return {
    roles,
    threshold,
    ip,
    device,
    failures,
    lockMinutes,
    lockThreshold,
  } as Rule;
}
export default function Policy({ reload }: { reload: () => void }) {
  const [rule, set] = useState<Rule>(),
    [edit, change] = useState<Rule>(),
    [msg, tell] = useState(''),
    [busy, wait] = useState(false);
  useEffect(() => {
    request({ action: 'status' })
      .then(set)
      .catch(() => tell('Không tải được chính sách bảo mật.'));
  }, []);
  const names = { admin: 'Admin', teacher: 'Giáo viên', student: 'Học viên' };
  return (
    <section className="policy36">
      <div className="r23">
        <div>
          <h2>Chính sách bảo mật</h2>
          <p>
            {rule
              ? 'Bắt buộc 2FA · ' +
                (rule.roles
                  .map((r) => names[r as keyof typeof names])
                  .join(', ') || 'Chưa áp dụng')
              : 'Đang lấy cấu hình…'}
          </p>
        </div>
        {rule && !edit && (
          <button
            className="btn"
            onClick={() => {
              change(rule);
              tell('');
            }}
          >
            <Icon n="shield" />
            Cài đặt chính sách
          </button>
        )}
      </div>
      {edit && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            wait(true);
            tell('');
            try {
              const password = new FormData(e.currentTarget).get('password');
              set(await request({ ...edit, password }));
              change(undefined);
              reload();
              tell('Đã lưu chính sách bảo mật.');
            } catch (err) {
              tell((err as Error).message);
            } finally {
              wait(false);
            }
          }}
        >
          <h3>Vai trò bắt buộc xác thực hai lớp</h3>
          <div className="choices36">
            {Object.entries(names).map(([k, v]) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={edit.roles.includes(k)}
                  onChange={(e) =>
                    change({
                      ...edit,
                      roles: e.target.checked
                        ? [...edit.roles, k]
                        : edit.roles.filter((x) => x !== k),
                    })
                  }
                />
                {v}
              </label>
            ))}
          </div>
          <p className="warning36">
            Khi lưu, các tài khoản thuộc vai trò đã chọn chưa bật 2FA sẽ bị đăng
            xuất và phải thiết lập Google Authenticator khi đăng nhập lại. Hãy
            bật 2FA cho bạn trước khi chọn vai trò của mình.
          </p>
          <h3>Tự động khóa đăng nhập</h3>
          <p>
            Áp dụng cho mọi tài khoản. Đăng nhập thành công sẽ đặt lại số lần
            sai mật khẩu và mã xác thực.
          </p>
          <div className="choices36">
            <label>
              Số lần sai trong 10 phút
              <input
                required
                type="number"
                min={3}
                max={20}
                value={edit.lockThreshold || ''}
                onChange={(e) =>
                  change({ ...edit, lockThreshold: Number(e.target.value) })
                }
              />
            </label>
            <label>
              Khóa trong
              <input
                required
                type="number"
                min={1}
                max={1440}
                value={edit.lockMinutes || ''}
                onChange={(e) =>
                  change({ ...edit, lockMinutes: Number(e.target.value) })
                }
              />{' '}
              phút
            </label>
          </div>
          <h3>Cảnh báo đăng nhập bất thường</h3>
          <p>
            Áp dụng cho Admin và các vai trò đã chọn. Cảnh báo gửi đến chuông
            Admin và email đã đăng ký nhận cảnh báo hệ thống.
          </p>
          <div className="choices36">
            {(['device', 'ip', 'failures'] as const).map((k, i) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={edit[k]}
                  onChange={(e) => change({ ...edit, [k]: e.target.checked })}
                />
                {
                  [
                    'Trình duyệt hoặc hệ điều hành mới',
                    'Địa chỉ IP mới',
                    'Nhiều lần đăng nhập sai',
                  ][i]
                }
              </label>
            ))}
          </div>
          {edit.failures && (
            <label>
              Ngưỡng trong 10 phút{' '}
              <input
                type="number"
                min={3}
                max={20}
                required
                value={edit.threshold || ''}
                onChange={(e) =>
                  change({ ...edit, threshold: Number(e.target.value) })
                }
              />{' '}
              lần
            </label>
          )}
          <div className="choices36">
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              required
              placeholder="Mật khẩu Admin hiện tại"
            />
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => {
                change(undefined);
                tell('');
              }}
            >
              Hủy
            </button>
            <button className="save36" disabled={busy}>
              Lưu chính sách
            </button>
          </div>
        </form>
      )}
      {msg && <p role="status">{msg}</p>}
    </section>
  );
}
