'use client';
import { useState, useRef, useEffect } from 'react';
import './protection.css';
type List = {
  currentIp: string | null;
  locks: {
    user_id: string;
    user: { email: string; display_name: string };
    count: number;
    ip: string | null;
    until: string;
  }[];
  ips: { ip: string; reason: string; actor: string; created_at: string }[];
};
type Task = {
  action: 'block' | 'unblock' | 'unlock';
  label: string;
  value: string;
};
const request = (body: object) =>
  fetch('/api/auth/login-protection', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
const time = (s: string) =>
  new Date(s).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
export default function Protection() {
  const [data, set] = useState<List>(),
    [ips, tab] = useState(false),
    [task, select] = useState<Task>(),
    [msg, tell] = useState(''),
    [error, warn] = useState(''),
    [busy, wait] = useState(false),
    [query, search] = useState(''),
    dialog = useRef<HTMLDialogElement>(null),
    seq = useRef(0);
  async function load() {
    const n = ++seq.current;
    try {
      const r = await request({ action: 'list' });
      if (!r.ok) throw Error();
      const list = await r.json();
      if (n === seq.current) set(list);
    } catch {
      if (n === seq.current)
        tell(
          'Không tải được danh sách. Kiểm tra quyền phân quyền của tài khoản Admin.',
        );
    }
  }
  useEffect(() => {
    if(location.hash==='#blocked'||location.hash==='#locks'){tab(location.hash==='#blocked');document.getElementById('protection37')?.scrollIntoView({block:'center'})}
    void load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, []);
  function open(action: Task['action'], label: string, value = '') {
    select({ action, label, value });
    warn('');
    tell('');
    dialog.current?.showModal();
  }
  const matches = (text: string) =>
    text.toLowerCase().includes(query.trim().toLowerCase());
  const locks =
      data?.locks.filter((l) =>
        matches([l.user.display_name, l.user.email, l.ip].join(' ')),
      ) || [],
    blocks =
      data?.ips.filter((i) => matches([i.ip, i.actor, i.reason].join(' '))) ||
      [];
  return (
    <section id="protection37" className="protect37">
      <div className="r23">
        <h2>Bảo vệ đăng nhập</h2>
        <button
          className="btn"
          onClick={() => open('block', 'Chặn địa chỉ IP')}
        >
          ＋ Chặn IP
        </button>
      </div>
      <div className="r23">
        <div className="tabs24">
          {['Tài khoản tạm khóa', 'IP bị chặn'].map((name, i) => (
            <button
              key={name}
              aria-pressed={ips === !!i}
              onClick={() => {
                tab(!!i);
                search('');
              }}
            >
              {name} ({data ? (i ? data.ips.length : data.locks.length) : '…'})
            </button>
          ))}
        </div>
        <input
          type="search"
          aria-label="Lọc danh sách bảo vệ"
          value={query}
          onChange={(e) => search(e.target.value)}
          placeholder={
            ips ? 'Tìm IP, lý do, người chặn…' : 'Tìm tài khoản hoặc IP…'
          }
        />
      </div>
      {ips && (
        <p>
          Chặn đăng ký và đăng nhập mới. IP hệ thống ghi nhận cho bạn là{' '}
          {data?.currentIp || 'chưa xác định'}.
        </p>
      )}
      <div className="entries37">
        {ips
          ? blocks.map((i) => (
              <div key={i.ip}>
                <span>
                  <b>{i.ip}</b>
                  <small>{i.reason}</small>
                </span>
                <span>
                  {i.actor}
                  <small>{time(i.created_at)}</small>
                </span>
                <button
                  className="btn"
                  onClick={() => open('unblock', 'Bỏ chặn ' + i.ip, i.ip)}
                >
                  Bỏ chặn
                </button>
              </div>
            ))
          : locks.map((l) => (
              <div key={l.user_id}>
                <span>
                  <b>{l.user.display_name}</b>
                  <small>{l.user.email}</small>
                </span>
                <span>
                  {l.count} lần sai · {l.ip || 'Chưa ghi nhận IP'}
                  <small>Tự mở lúc {time(l.until)}</small>
                </span>
                <button
                  className="btn"
                  onClick={() =>
                    open('unlock', 'Mở khóa ' + l.user.email, l.user_id)
                  }
                >
                  Mở khóa
                </button>
              </div>
            ))}
        {data && !(ips ? blocks : locks).length && (
          <p>
            {query
              ? 'Không có kết quả phù hợp.'
              : ips
                ? 'Chưa có địa chỉ IP nào bị chặn.'
                : 'Không có tài khoản nào đang tạm khóa.'}
          </p>
        )}
      </div>
      {msg && <p role="status">{msg}</p>}
      <dialog
        className="mfa35"
        ref={dialog}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => select(undefined)}
      >
        {task && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              wait(true);
              warn('');
              const form = Object.fromEntries(new FormData(e.currentTarget));
              try {
                const r = await request({
                  ...form,
                  action: task.action,
                  ...(task.action === 'unlock'
                    ? { id: task.value }
                    : task.action === 'unblock'
                      ? { ip: task.value }
                      : {}),
                });
                if (!r.ok) {
                  warn(
                    r.status === 403
                      ? 'Bạn không có quyền thực hiện thao tác này.'
                      : task.action === 'block'
                        ? 'Kiểm tra mật khẩu và địa chỉ IP. Không thể chặn IP hiện tại hoặc localhost.'
                        : 'Kiểm tra mật khẩu và trạng thái mới nhất của danh sách.',
                  );
                  return;
                }
                dialog.current?.close();
                tab(task.action !== 'unlock');
                search('');
                tell(
                  task.action === 'unlock'
                    ? 'Đã mở khóa tài khoản.'
                    : task.action === 'block'
                      ? 'Đã chặn IP.'
                      : 'Đã bỏ chặn IP.',
                );
                await load();
              } catch {
                warn('Không kết nối được máy chủ.');
              } finally {
                wait(false);
              }
            }}
          >
            <h2>{task.label}</h2>
            {task.action === 'block' && (
              <>
                <input
                  name="ip"
                  placeholder="Địa chỉ IPv4 hoặc IPv6"
                  required
                  maxLength={45}
                />
                <input
                  name="reason"
                  placeholder="Lý do chặn"
                  maxLength={200}
                  required
                />
              </>
            )}
            <input
              type="password"
              name="password"
              placeholder="Mật khẩu Admin hiện tại"
              required
              autoComplete="current-password"
            />
            {error && <p role="alert">{error}</p>}
            <button
              className="soft35"
              type="button"
              disabled={busy}
              onClick={() => dialog.current?.close()}
            >
              Hủy
            </button>
            <button disabled={busy}>Xác nhận</button>
          </form>
        )}
      </dialog>
    </section>
  );
}
