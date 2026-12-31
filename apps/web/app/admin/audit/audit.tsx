'use client';
import {
  useState,
  useEffect,
  useRef,
  Fragment,
  type CSSProperties,
} from 'react';
import { Icon } from '../icons';
import { Pick } from '../orders/orders';
import './audit.css';
type Row = {
  id: string;
  actor: string;
  actorId: string;
  email: string;
  role: string;
  area: string;
  action: string;
  resource: string;
  target: string;
  createdAt: string;
  success: boolean;
  status: number;
  ip: string;
  agent: string;
  changes: { field: string; before: string; after: string }[];
};
type Result = {
  rows: Row[];
  actors: Pick<Row, 'actorId' | 'actor' | 'email'>[];
  areas: { area: string }[];
  stats: { action: string; success: boolean; _count: number }[];
  total: number;
};
const cards = [
  ['Tất cả thao tác', 'history30', '#7351d4'],
  ['Thêm mới', 'plus', '#00856b'],
  ['Chỉnh sửa', 'edit', '#236bd4'],
  ['Xóa', 'del', '#cc2948'],
] as const;
const init = {
  days: '30',
  q: '',
  action: '',
  actorId: '',
  area: '',
  result: '',
  page: '1',
};
const date = (r: Row) =>
  new Date(r.createdAt).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
  });
function person(r: Row) {
  return (
    <div className="person30">
      <span className="avatar30">
        {r.actor
          .split(' ')
          .map((s) => s[0])
          .slice(-2)
          .join('')
          .toUpperCase()}
      </span>
      <div>
        <b>{r.actor}</b>
        <small>
          {r.role === 'admin'
            ? 'Quản trị viên'
            : r.role === 'teacher'
              ? 'Giáo viên'
              : r.role}
        </small>
      </div>
    </div>
  );
}
function tag(r: Row, status = false) {
  const color = status
    ? r.success
      ? '#00785c'
      : '#b6283e'
    : (cards.find((c) => c[0] === r.action)?.[2] ?? '#176354');
  return (
    <span className="tag30" style={{ color, background: color + '13' }}>
      {status ? (r.success ? 'Thành công' : 'Thất bại') : r.action}
    </span>
  );
}
export default function Audit() {
  const [f, set] = useState(init),
    [data, show] = useState<Result>(),
    [error, fail] = useState(false),
    [row, select] = useState<Row>(),
    ref = useRef<HTMLDialogElement>(null);
  const url =
    '/api/auth/admin-audit?' +
    new URLSearchParams(Object.entries(f).filter(([, v]) => v));
  function change(key: keyof typeof init, v: string) {
    set((prev) => ({ ...prev, page: '1', [key]: v }));
  }
  useEffect(() => {
    function find(e: Event) {
      change('q', (e as CustomEvent<string>).detail);
    }
    window.addEventListener('admin-search', find);
    return () => window.removeEventListener('admin-search', find);
  }, []);
  useEffect(() => {
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(url, {
          signal: ctrl.signal,
          cache: 'no-store',
        });
        if (!res.ok) throw Error();
        const d = await res.json();
        if (!ctrl.signal.aborted) {
          show(d);
          fail(false);
        }
      } catch {
        if (!ctrl.signal.aborted) {
          show(undefined);
          fail(true);
        }
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [url]);
  function pick(k: keyof typeof init, items: Record<string, string>) {
    return (
      <Pick
        calendar={k === 'days'}
        items={items}
        value={f[k]}
        onPick={(v) => change(k, v)}
      />
    );
  }
  function open(r: Row) {
    select(r);
    ref.current?.showModal();
  }
  const page = Number(f.page);
  return (
    <main id="reports" className="orders24 audit30">
      <div className="title">
        <div>
          <h1>Nhật ký hoạt động</h1>
          <p>
            Tra cứu thao tác quản trị và đối chiếu dữ liệu trước và sau thay
            đổi.
          </p>
        </div>
        <div className="r23">
          {pick('days', {
            1: 'Hôm nay',
            7: '7 ngày qua',
            30: '30 ngày qua',
            90: '90 ngày qua',
          })}
          <a
            className="btn solid"
            download="LingoStep-audit.xlsx"
            href={url + '&excel=1'}
          >
            <Icon n="download" />
            Xuất Excel
          </a>
        </div>
      </div>
      <div className="rack">
        {cards.map(([label, icon, color], i) => {
          const key = i ? label : '',
            stats = data?.stats.filter((s) => !key || s.action === key) ?? [],
            n = (ok: boolean) =>
              stats
                .filter((s) => s.success === ok)
                .reduce((a, s) => a + s._count, 0);
          return (
            <button
              key={label}
              style={{ '--t': color } as CSSProperties}
              aria-pressed={f.action === key}
              onClick={() => change('action', key)}
            >
              <span className="k">
                <i>
                  <Icon n={icon} />
                </i>
                {label}
              </span>
              <strong>{data ? n(true) + n(false) : '—'}</strong>
              <small>
                {n(true)} thành công · {n(false)} thất bại
              </small>
            </button>
          );
        })}
      </div>
      <section>
        <div className="auditbar">
          <h2>Lịch sử thao tác</h2>
          {pick('actorId', {
            '': 'Tài khoản',
            ...Object.fromEntries(
              data?.actors.map((a) => [a.actorId, a.actor + ' · ' + a.email]) ??
                [],
            ),
          })}
          {pick('area', {
            '': 'Phân hệ',
            ...Object.fromEntries(
              data?.areas.map((a) => [a.area, a.area]) ?? [],
            ),
          })}
          {pick('action', {
            '': 'Thao tác',
            ...Object.fromEntries(cards.slice(1).map(([l]) => [l, l])),
          })}
          {pick('result', {
            '': 'Kết quả',
            ok: 'Thành công',
            fail: 'Thất bại',
          })}
          <button
            className="filter24"
            onClick={() => set({ ...init, q: f.q, days: f.days })}
            aria-label="Đặt lại bộ lọc bảng"
          >
            <Icon n="reset" />
          </button>
        </div>
        <div className="scroll23">
          <table>
            <thead>
              <tr>
                {[
                  'Thời gian',
                  'Người thực hiện',
                  'Thao tác',
                  'Nội dung',
                  'Kết quả',
                  'Chi tiết',
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data?.rows.map((r) => (
                <tr key={r.id} onClick={() => open(r)}>
                  <td>
                    {date(r).split(' ')[0]}
                    <small>{date(r).split(' ')[1]}</small>
                  </td>
                  <td>{person(r)}</td>
                  <td>{tag(r)}</td>
                  <td>
                    <b>{r.target}</b>
                    <small>
                      {r.area} · {r.resource}
                    </small>
                  </td>
                  <td>{tag(r, true)}</td>
                  <td>
                    <button className="filter24" aria-label={'Xem ' + r.target}>
                      <Icon n="eye" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!data?.rows.length && (
            <p>
              {error
                ? 'Không tải được nhật ký.'
                : data
                  ? 'Không có hoạt động phù hợp.'
                  : 'Đang tải…'}
            </p>
          )}
        </div>
        <div className="bottom30">
          <small>
            {data?.total ?? 0} hoạt động · Trang {page}
          </small>
          <div className="group30">
            {[-1, 1].map((d) => (
              <button
                className="filter24"
                key={d}
                disabled={d < 0 ? page <= 1 : page * 7 >= (data?.total ?? 0)}
                onClick={() => change('page', String(page + d))}
              >
                {d < 0 ? 'Trước' : 'Sau'}
              </button>
            ))}
          </div>
        </div>
      </section>
      <dialog id="audit30" ref={ref}>
        <div className="r23">
          <h2>Chi tiết hoạt động</h2>
          <button
            className="round"
            aria-label="Đóng"
            onClick={() => ref.current?.close()}
          >
            <Icon n="close" />
          </button>
        </div>
        {row && (
          <>
            <div className="profile30">
              {person(row)}
              {row.email}
              {tag(row, true)}
            </div>
            <div className="info30">
              {Object.entries({
                'Thời gian': date(row),
                'Phân hệ': row.area,
                'Thao tác': row.action + ' · ' + row.target,
                'Mã dữ liệu': row.resource,
                'IP kết nối': row.ip,
                'Ứng dụng gửi yêu cầu': row.agent,
              }).map(([k, v]) => (
                <div key={k}>
                  <small>{k}</small>
                  {v}
                </div>
              ))}
            </div>
            <h3>Lịch sử thay đổi</h3>
            {!row.success ? (
              <p className="warning30">Thao tác thất bại · HTTP {row.status}</p>
            ) : row.changes.length ? (
              <div className="change30">
                <b>Trường</b>
                <b>Trước</b>
                <b>Sau</b>
                {row.changes.map((c) => (
                  <Fragment key={c.field}>
                    <span>{c.field}</span>
                    <span className="before30">{c.before || '—'}</span>
                    <span className="after30">{c.after || '—'}</span>
                  </Fragment>
                ))}
              </div>
            ) : (
              <p>Không có dữ liệu đối chiếu cho thao tác này.</p>
            )}
          </>
        )}
      </dialog>
    </main>
  );
}
