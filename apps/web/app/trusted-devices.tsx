'use client';
import { useState, useEffect, useRef } from 'react';
import { Icon } from './admin/icons';
import './trusted-devices.css';
type Device = {
  id: string;
  current: boolean;
  device: string;
  kind: string;
  ip: string | null;
  used_at: string;
  expires_at: string;
};
const request = (data: object) =>
  fetch('/api/auth/trusted-devices', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
const date = (s: string) =>
  new Date(s).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    dateStyle: 'short',
    timeStyle: 'short',
  });
export default function TrustedDevices() {
  const [rows, set] = useState<Device[]>(),
    [error, warn] = useState(''),
    [task, select] = useState<Device | 'all'>(),
    [busy, wait] = useState(false),
    modal = useRef<HTMLDialogElement>(null),
    seq = useRef(0);
  async function load() {
    const n = ++seq.current;
    try {
      const r = await request({ action: 'list' });
      if (!r.ok) throw Error();
      const result = await r.json();
      if (n === seq.current) {
        set(result);
        warn('');
      }
    } catch {
      if (n === seq.current) warn('Chưa tải được danh sách thiết bị.');
    }
  }
  useEffect(() => {
    void load();
    const t = setInterval(load, 30000);
    window.addEventListener('focus', load);
    return () => {
      clearInterval(t);
      window.removeEventListener('focus', load);
    };
  }, []);
  function open(item: Device | 'all') {
    select(item);
    modal.current?.showModal();
  }
  async function forget() {
    if (!task || busy) return;
    wait(true);
    try {
      const r = await request(
        task === 'all' ? { id: 'all' } : { id: task.id, current: task.current },
      );
      if (!r.ok) throw Error();
      await load();
    } catch {
      warn('Không thể thu hồi. Vui lòng thử lại.');
    } finally {
      modal.current?.close();
      wait(false);
    }
  }
  return (
    <section className="trust38">
      <div className="line38">
        <div>
          <h2>Thiết bị tin cậy {rows && <small>{rows.length}</small>}</h2>
          <p>
            Tài khoản của bạn · Bỏ qua mã 2FA trong 30 ngày trên trình duyệt đã
            xác minh.
          </p>
        </div>
        {!!rows?.length && (
          <button className="red38" onClick={() => open('all')}>
            Thu hồi tất cả
          </button>
        )}
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : !rows ? (
        <p>Đang tải…</p>
      ) : !rows.length ? (
        <p>
          Chưa ghi nhớ thiết bị nào. Khi đăng nhập, chọn “Ghi nhớ thiết bị này”
          ở bước nhập mã Google Authenticator.
        </p>
      ) : (
        rows.map((d) => (
          <div className="line38 entry38" key={d.id}>
            <div className="name38">
              <i>
                <Icon
                  n={
                    d.kind === 'phone'
                      ? 'phone34'
                      : d.kind === 'tablet'
                        ? 'tablet34'
                        : 'screen'
                  }
                />
              </i>
              <div>
                <strong>{d.device}</strong>{' '}
                {d.current && <small>Hiện tại</small>}
                <p>IP · {d.ip || 'Chưa ghi nhận'}</p>
              </div>
            </div>
            <div>
              <strong>Hết hạn {date(d.expires_at)}</strong>
              <p>Dùng gần nhất {date(d.used_at)}</p>
            </div>
            <button onClick={() => open(d)}>Thu hồi</button>
          </div>
        ))
      )}
      <dialog
        ref={modal}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <h2>Thu hồi quyền tin cậy?</h2>
        <p>
          {task === 'all' ? 'Tất cả thiết bị' : task?.device} sẽ phải xác minh
          2FA ở lần đăng nhập tiếp theo. Các phiên đang hoạt động vẫn được giữ.
        </p>
        <div className="line38">
          <button disabled={busy} onClick={() => modal.current?.close()}>
            Hủy
          </button>
          <button className="red38" disabled={busy} onClick={forget}>
            Xác nhận thu hồi
          </button>
        </div>
      </dialog>
    </section>
  );
}
