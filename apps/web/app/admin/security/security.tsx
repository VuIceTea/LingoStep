'use client';
import { useState, useEffect, type CSSProperties } from 'react';
import { Icon } from '../icons';
import '../analytics/analytics.css';
import './security.css';
type Adoption = {
  role: string;
  enabled: number;
  total: number;
  required: boolean;
};
type Stats = {
  asOf: string;
  days: number;
  alerts: number;
  suspended: number;
  temporaryOnly: number;
  ips: number;
  adoption: Adoption[];
  series: { date: string; count: number }[];
  page: number;
  matched: number;
  items: { id: number; title: string; body: string; at: number }[];
};
const roles: Record<string, string> = {
  admin: 'Admin',
  teacher: 'Giáo viên',
  student: 'Học viên',
};
const percent = (r: Adoption) =>
  r.total
    ? ((100 * r.enabled) / r.total).toLocaleString('vi-VN', {
        maximumFractionDigits: 1,
      }) + '%'
    : '—';
const day = (s: string) => s.slice(8) + '/' + s.slice(5, 7);
const time = (v: number | string) =>
  new Date(v).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    dateStyle: 'short',
    timeStyle: 'short',
  });
export default function Security() {
  const [data, set] = useState<Stats>(),
    [days, range] = useState(7),
    [date, choose] = useState(''),
    [page, turn] = useState(1),
    [q, search] = useState(''),
    [error, warn] = useState(''),
    [active, pick] = useState(0),
    [refresh, reload] = useState(0);
  useEffect(() => {
    const find = (e: Event) => {
      search((e as CustomEvent<string>).detail.trim().slice(0, 120));
      turn(1);
    };
    window.addEventListener('admin-search', find);
    return () => window.removeEventListener('admin-search', find);
  }, []);
  useEffect(() => {
    const ctrl = new AbortController();
    async function load() {
      try {
        const params = new URLSearchParams({
          view: 'security',
          days: String(days),
          date,
          q,
          page: String(page),
        });
        const r = await fetch('/api/auth/admin-monitor?' + params, {
          cache: 'no-store',
          signal: ctrl.signal,
        });
        if (r.status === 401) {
          location.replace('/login');
          return;
        }
        if (!r.ok)
          throw Error(
            r.status === 403
              ? 'Tài khoản cần quyền quản lý phân quyền để xem báo cáo này.'
              : 'Không thể cập nhật dữ liệu bảo mật.',
          );
        const value = await r.json();
        if (!ctrl.signal.aborted) {
          set(value);
          warn('');
        }
      } catch (e) {
        if (!ctrl.signal.aborted) warn((e as Error).message);
      }
    }
    const first = setTimeout(load, 200),
      timer = setInterval(load, 30000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      ctrl.abort();
    };
  }, [days, date, q, page, refresh]);
  const all = data?.adoption[0],
    max = Math.max(1, ...(data?.series.map((x) => x.count) || []));
  return (
    <main id="reports" className="security39">
      <div className="title">
        <div>
          <h1>Tổng quan bảo mật</h1>
          <p>
            {data
              ? 'Cập nhật lúc ' + time(data.asOf) + ' · Tự làm mới mỗi 30 giây'
              : 'Theo dõi đăng nhập và bảo vệ tài khoản.'}
          </p>
        </div>
        <div className="r23">
          <div className="seg20">
            {[7, 30].map((n) => (
              <button
                key={n}
                aria-pressed={days === n}
                onClick={() => {
                  range(n);
                  choose('');
                  turn(1);
                }}
              >
                {n} ngày
              </button>
            ))}
          </div>
          <a className="btn solid" href="/admin/sessions">
            <Icon n="shield" />
            Quản lý bảo mật
          </a>
        </div>
      </div>
      {error && (
        <p role="alert">
          {error}{' '}
          <button className="btn" onClick={() => reload(refresh + 1)}>
            Thử lại
          </button>
        </p>
      )}
      {!data && !error && <section>Đang tải thống kê…</section>}
      {data && all && (
        <>
          <div className="rack">
            {(
              [
                [
                  'Đăng nhập bất thường',
                  'history30',
                  '#d07110',
                  data.alerts,
                  'Cảnh báo trong ' + data.days + ' ngày',
                ],
                [
                  'Tài khoản bị khóa',
                  'lock',
                  '#cc294e',
                  data.suspended + data.temporaryOnly,
                  data.temporaryOnly +
                    ' tạm khóa · ' +
                    data.suspended +
                    ' đình chỉ',
                ],
                [
                  'IP bị chặn',
                  'screen',
                  '#7250d4',
                  data.ips,
                  'Địa chỉ đang bị chặn',
                ],
                [
                  'Tỷ lệ sử dụng 2FA',
                  'shield',
                  '#008568',
                  percent(all),
                  all.enabled + ' / ' + all.total + ' tài khoản hoạt động',
                ],
              ] as const
            ).map(([name, icon, color, num, hint], i) => (
              <button
                key={name}
                className="card39"
                style={{ '--t': color } as CSSProperties}
                aria-pressed={active === i}
                onClick={() => pick(i)}
              >
                <span className="k">
                  <i>
                    <Icon n={icon} />
                  </i>
                  {name}
                </span>
                <strong>{num}</strong>
                <small>{hint}</small>
              </button>
            ))}
          </div>
          {active > 0 && (
            <section className="r23 jump39">
              {active === 1 ? (
                <>
                  <h2>Quản lý tài khoản bị khóa</h2>
                  <div className="r23">
                    <a className="btn" href="/admin/sessions#locks">
                      Tạm khóa ({data.temporaryOnly}) →
                    </a>
                    <a className="btn" href="/admin/users">
                      Đình chỉ ({data.suspended}) →
                    </a>
                  </div>
                </>
              ) : active === 2 ? (
                <>
                  <h2>Chặn đăng ký và đăng nhập mới</h2>
                  <a className="btn" href="/admin/sessions#blocked">
                    Danh sách IP →
                  </a>
                </>
              ) : (
                <>
                  <h2>
                    {all.total - all.enabled} tài khoản hoạt động chưa bật 2FA
                  </h2>
                  <a className="btn" href="/admin/sessions">
                    Cài đặt chính sách →
                  </a>
                </>
              )}
            </section>
          )}
          <div className="graphs">
            <section>
              <div className="r23">
                <h2>Cảnh báo đăng nhập</h2>
                <small>
                  {day(data.series[0].date)} –{' '}
                  {day(data.series[data.series.length - 1].date)}
                </small>
              </div>
              <p className="hint">
                IP mới, trình duyệt hoặc hệ điều hành mới và nhiều lần đăng nhập
                sai.
              </p>
              <div className="plot39">
                <div style={{ minWidth: data.days * 45 }}>
                  {data.series.map((d) => (
                    <button
                      key={d.date}
                      aria-pressed={date === d.date}
                      aria-label={day(d.date) + ' · ' + d.count + ' cảnh báo'}
                      onClick={() => {
                        choose(date === d.date ? '' : d.date);
                        turn(1);
                        pick(0);
                      }}
                    >
                      <span
                        style={{ height: Math.max(3, (d.count * 115) / max) }}
                      >
                        <b>{d.count}</b>
                      </span>
                      <small>{day(d.date)}</small>
                    </button>
                  ))}
                </div>
              </div>
              <small>
                Chọn cột để lọc lịch sử theo ngày. Mỗi cảnh báo được tính một
                lần.
              </small>
            </section>
            <section>
              <div className="r23">
                <h2>2FA theo vai trò</h2>
                <small>Hiện tại</small>
              </div>
              {data.adoption.slice(1).map((r) => (
                <div key={r.role} className="role39">
                  <div className="r23">
                    <b>
                      {roles[r.role]} {r.required && <em>Bắt buộc</em>}
                    </b>
                    <span>
                      {r.enabled} / {r.total} · <b>{percent(r)}</b>
                    </span>
                  </div>
                  <progress
                    aria-label={roles[r.role]}
                    max={r.total || 1}
                    value={r.enabled}
                  />
                </div>
              ))}
              <small>
                Tài khoản có nhiều vai trò chỉ được tính một lần trong tỷ lệ
                chung.
              </small>
            </section>
          </div>
          <section>
            <div className="r23">
              <h2>Lịch sử cảnh báo · {data.matched}</h2>
              {date && (
                <button
                  className="btn"
                  onClick={() => {
                    choose('');
                    turn(1);
                  }}
                >
                  {day(date)} ×
                </button>
              )}
            </div>
            {q && <p className="hint">Tìm kiếm “{q}”</p>}
            {data.items.map((x) => (
              <div className="event39" key={x.id}>
                <div>
                  <b>{x.title.replace(/^Bảo mật · /, '')}</b>
                  <p>{x.body}</p>
                </div>
                <small>{time(x.at)}</small>
              </div>
            ))}
            {!data.items.length && (
              <p className="hint">
                Không có cảnh báo phù hợp trong khoảng thời gian này.
              </p>
            )}
            {data.matched > 8 && (
              <div className="r23">
                <button
                  className="btn"
                  disabled={data.page <= 1}
                  onClick={() => turn(data.page - 1)}
                >
                  Trước
                </button>
                Trang {data.page} / {Math.ceil(data.matched / 8)}
                <button
                  className="btn"
                  disabled={data.page * 8 >= data.matched}
                  onClick={() => turn(data.page + 1)}
                >
                  Sau
                </button>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
