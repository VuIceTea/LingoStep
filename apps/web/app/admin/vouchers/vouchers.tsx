'use client';
import { useId, useEffect, useState, useRef, type CSSProperties } from 'react';
import { Icon } from '../icons';

import '../analytics/analytics.css';
import '../orders/orders.css';
import './vouchers.css';
const api = '/api/auth/admin-vouchers',
  money = (n: number) => n.toLocaleString('vi-VN') + ' ₫';
const statuses = [
    'Tất cả',
    'Đang chạy',
    'Sắp diễn ra',
    'Tạm dừng',
    'Hết lượt',
    'Hết hạn',
  ],
  colors = ['', '#008568', '#3575d5', '#a96200', '#7046cf', '#c63243'];
const local = (s: string) =>
  new Date(Date.parse(s) + 7 * 3600000).toISOString().slice(0, 16);
const stamp = (s: string) =>
  local(s).replace(/(\d+)-(\d+)-(\d+)T/, '$3/$2/$1 · ');
function blank() {
  return {
    id: undefined as string | undefined,
    code: '',
    courseId: null as string | null,
    percent: true,
    value: 20,
    cap: 50000,
    minimum: 100000,
    quota: 100,
    perUser: 1,
    start: new Date().toISOString(),
    end: new Date(Date.now() + 30 * 86400000).toISOString(),
    paused: false,
  };
}
type Draft = ReturnType<typeof blank>;
type Row = Draft & { used: number; held: number; total: number };
type Data = {
  rows: Row[];
  courses: { title: string; slug: string; price: number | null; id: string }[];
};
function status(r: Row) {
  return Date.parse(r.end) <= Date.now()
    ? 5
    : r.used + r.held >= r.quota
      ? 4
      : r.paused
        ? 3
        : Date.parse(r.start) > Date.now()
          ? 2
          : 1;
}
const benefit = (r: Draft) => (r.percent ? r.value + '%' : money(r.value));
function strip({ used, held, total, ...r }: Row) {
  return r;
}
export default function Vouchers() {
  const [data, set] = useState<Data>({ rows: [], courses: [] }),
    [q, search] = useState(''),
    [type, filter] = useState(''),
    [tab, select] = useState(0),
    [error, warn] = useState(''),
    [busy, lock] = useState(false),
    [d, change] = useState(blank),
    [mode, show] = useState(''),
    [version, reload] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let live = true;
    async function load() {
      try {
        const res = await fetch(api, { cache: 'no-store' });
        if (!res.ok) throw Error();
        const json = await res.json();
        if (live) set(json);
      } catch {
        if (live)
          warn('Không tải được voucher. Hãy kiểm tra quyền quản lý đơn hàng.');
      }
    }
    void load();
    const timer = setInterval(load, 30000);
    const find = (e: Event) => search((e as CustomEvent<string>).detail);
    window.addEventListener('admin-search', find);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener('admin-search', find);
    };
  }, [version]);
  function open(m: string, r = blank()) {
    change(r);
    show(m);
    warn('');
    dialog.current?.showModal();
  }
  async function save(r: Draft) {
    if (busy) return;
    if (Date.parse(r.start) >= Date.parse(r.end) || r.perUser > r.quota)
      return warn('Kiểm tra thời gian hiệu lực và giới hạn mỗi học viên.');
    lock(true);
    warn('');
    try {
      const res = await fetch(api, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(r),
      });
      if (!res.ok)
        return warn(
          res.status === 409
            ? 'Mã bị trùng hoặc giới hạn thấp hơn số lượt đã dùng và đang giữ.'
            : 'Không thể lưu. Kiểm tra thông tin voucher và quyền quản trị.',
        );
      dialog.current?.close();
      reload((x) => x + 1);
    } catch {
      warn('Không kết nối được máy chủ.');
    } finally {
      lock(false);
    }
  }
  const courses: Record<string, string> = {
    '': 'Tất cả khóa học',
    ...Object.fromEntries(data.courses.map((c) => [c.id, c.title])),
  };
  const rows = data.rows.filter(
    (r) =>
      (!tab || status(r) === tab) &&
      (!type || String(r.percent) === type) &&
      (r.code + ' ' + courses[r.courseId || ''])
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  function field(
    k: 'value' | 'quota' | 'minimum' | 'perUser' | 'cap',
    label: string,
  ) {
    return (
      <label>
        {label}
        <input
          type="number"
          required
          disabled={k === 'cap' && !d.percent}
          min={k === 'minimum' ? 0 : 1}
          max={k === 'value' && d.percent ? 100 : 999999999}
          value={Number.isNaN(d[k]) ? '' : d[k]}
          onChange={(e) => change({ ...d, [k]: e.target.valueAsNumber })}
        />
      </label>
    );
  }
  const current = data.rows.find((r) => r.id === d.id);
  return (
    <main id="reports" className="orders24 voucher27">
      <div className="title">
        <div>
          <h1>Mã giảm giá & voucher</h1>
          <p>Quản lý ưu đãi học phí, thời hạn và lượt sử dụng.</p>
        </div>
        <div className="r23">
          <button className="btn" onClick={() => open('test')}>
            <Icon n="eye" /> Thử áp mã
          </button>
          <button className="btn solid" onClick={() => open('edit')}>
            <Icon n="create" /> Tạo voucher
          </button>
        </div>
      </div>
      {!mode && error && <p className="amt24">{error}</p>}
      <div className="rack">
        {['Tổng voucher', 'Đang chạy', 'Lượt sử dụng', 'Tổng tiền giảm'].map(
          (l, i) => (
            <section
              key={l}
              style={
                {
                  '--t': ['#7651d5', '#008568', '#3379d3', '#dc7620'][i],
                } as CSSProperties
              }
            >
              <div className="k">
                <i>
                  <Icon
                    n={(['promo', 'clock24', 'users', 'cash23'] as const)[i]}
                  />
                </i>
                {l}
              </div>
              <strong>
                {
                  [
                    data.rows.length,
                    data.rows.filter((r) => status(r) === 1).length,
                    data.rows.reduce((n, r) => n + r.used, 0),
                    money(data.rows.reduce((n, r) => n + r.total, 0)),
                  ][i]
                }
              </strong>
              <small>
                {
                  [
                    'Tất cả chương trình',
                    'Trong thời gian hiệu lực',
                    'Đơn đã thanh toán',
                    'Ưu đãi đã áp dụng',
                  ][i]
                }
              </small>
            </section>
          ),
        )}
      </div>
      <section>
        <div className="r23">
          <div className="tabs24">
            {statuses.map((s, i) => (
              <button
                key={s}
                className={tab === i ? 'sel24' : ''}
                onClick={() => select(i)}
              >
                {s}
              </button>
            ))}
          </div>
          <Pick
            items={{
              '': 'Loại ưu đãi',
              true: 'Phần trăm',
              false: 'Số tiền cố định',
            }}
            value={type}
            onPick={filter}
          />
        </div>
        <div className="scroll23">
          <table>
            <thead>
              <tr>
                {[
                  'Mã giảm giá',
                  'Ưu đãi',
                  'Lượt dùng',
                  'Thời gian hiệu lực',
                  'Trạng thái',
                  'Thao tác',
                ].map((l) => (
                  <th key={l}>{l}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const k = status(r),
                  color = colors[k];
                return (
                  <tr
                    key={r.id}
                    style={
                      { '--t': color, '--p': color + '16' } as CSSProperties
                    }
                  >
                    <td>
                      <div className="student24">
                        <span className="ticket27">
                          <Icon n="promo" />
                        </span>
                        <div>
                          <b>{r.code}</b>
                          <small>{courses[r.courseId || '']}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <b className={r.percent ? '' : 'amount'}>{benefit(r)}</b>
                      <small>Từ {money(r.minimum)}</small>
                    </td>
                    <td>
                      {r.used} / {r.quota}
                      {!!r.held && <small>Giữ {r.held} lượt</small>}
                      <div className="meter27">
                        <div
                          style={{
                            width: (100 * (r.used + r.held)) / r.quota + '%',
                          }}
                        />
                      </div>
                    </td>
                    <td>
                      {stamp(r.start)}
                      <small>đến {stamp(r.end)}</small>
                    </td>
                    <td>
                      <span className="pill27">{statuses[k]}</span>
                    </td>
                    <td>
                      <div className="ops27">
                        <button
                          title="Chi tiết"
                          className="eye24"
                          onClick={() => open('view', strip(r))}
                        >
                          <Icon n="eye" />
                        </button>
                        <button
                          className="eye24"
                          title="Chỉnh sửa"
                          onClick={() => open('edit', strip(r))}
                        >
                          <Icon n="edit" />
                        </button>
                        {k < 4 && (
                          <button
                            className="eye24"
                            title={r.paused ? 'Tiếp tục' : 'Tạm dừng'}
                            disabled={busy}
                            onClick={() =>
                              save({ ...strip(r), paused: !r.paused })
                            }
                          >
                            <Icon n={r.paused ? 'play' : 'pause'} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!rows.length && <p>Chưa có voucher phù hợp.</p>}
        <div className="r23">
          <small>{rows.length} voucher · Giờ Việt Nam</small>
          <button
            className="b24"
            onClick={() => {
              filter('');
              select(0);
              search('');
              const input = document.querySelector<HTMLInputElement>(
                'header .search input',
              );
              if (input) input.value = '';
            }}
          >
            Đặt lại bộ lọc
          </button>
        </div>
      </section>
      <dialog
        ref={dialog}
        className="voucherDialog"
        onClose={() => {
          show('');
          warn('');
        }}
      >
        <div className="r23">
          <h2>
            {mode === 'test'
              ? 'Thử áp mã'
              : mode === 'view'
                ? 'Chi tiết voucher'
                : d.id
                  ? 'Chỉnh sửa voucher'
                  : 'Tạo voucher'}
          </h2>
          <button
            className="close27"
            aria-label="Đóng"
            onClick={() => dialog.current?.close()}
          >
            <Icon n="close" />
          </button>
        </div>
        {mode === 'edit' ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save(d);
            }}
          >
            <div className="form27">
              <label>
                Mã giảm giá
                <input
                  required
                  pattern="[a-zA-Z0-9_]{3,24}"
                  placeholder="VD: HOCVUI20"
                  value={d.code}
                  onChange={(e) =>
                    change({ ...d, code: e.target.value.toUpperCase() })
                  }
                />
              </label>
              <div>
                Áp dụng cho
                <Pick
                  items={courses}
                  value={d.courseId || ''}
                  onPick={(v) => change({ ...d, courseId: v || null })}
                />
              </div>
              <div>
                Loại ưu đãi
                <Pick
                  items={{ true: 'Phần trăm', false: 'Số tiền cố định' }}
                  value={String(d.percent)}
                  onPick={(v) =>
                    change({
                      ...d,
                      percent: v === 'true',
                      value: v === 'true' ? 20 : 20000,
                      cap: v === 'true' ? 50000 : 0,
                    })
                  }
                />
              </div>
              {field('value', d.percent ? 'Mức giảm (%)' : 'Mức giảm (₫)')}
              {field('cap', 'Giảm tối đa (₫)')}
              {field('minimum', 'Đơn tối thiểu (₫)')}
              {field('quota', 'Tổng lượt sử dụng')}
              {field('perUser', 'Lượt mỗi học viên')}
              {(['start', 'end'] as const).map((k) => (
                <label key={k}>
                  {k === 'start' ? 'Bắt đầu' : 'Kết thúc'}
                  <input
                    type="datetime-local"
                    required
                    value={d[k] ? local(d[k]) : ''}
                    onChange={(e) =>
                      change({
                        ...d,
                        [k]: e.target.value
                          ? new Date(e.target.value + ':00+07:00').toISOString()
                          : '',
                      })
                    }
                  />
                </label>
              ))}
            </div>
            <div className="ops27">
              <button
                type="button"
                className="btn"
                onClick={() => dialog.current?.close()}
              >
                Hủy
              </button>
              <button disabled={busy} className="btn solid">
                Lưu voucher
              </button>
            </div>
          </form>
        ) : mode === 'view' ? (
          <>
            <h3>
              {d.code} · {benefit(d)}
            </h3>
            <p>
              {courses[d.courseId || '']} · Đơn từ {money(d.minimum)}{' '}
              {d.percent && ' · Giảm tối đa ' + money(d.cap)}
            </p>
            <p>
              {stamp(d.start)} → {stamp(d.end)}
            </p>
            <p>
              {current?.used}/{d.quota} lượt · {d.perUser} lượt mỗi học viên
            </p>
            <button className="btn solid" onClick={() => show('edit')}>
              Chỉnh sửa
            </button>
          </>
        ) : mode === 'test' ? (
          <Simulator rows={data.rows} courses={data.courses} />
        ) : null}
        {error && <p className="amt24">{error}</p>}
      </dialog>
    </main>
  );
}
function Simulator({
  rows,
  courses,
}: {
  rows: Row[];
  courses: Data['courses'];
}) {
  const [id, pick] = useState(''),
    [code, set] = useState('');
  const price = courses.find((c) => c.id === id)?.price || 0,
    r = rows.find((r) => r.code === code.trim().toUpperCase());
  const cut =
    r &&
    status(r) === 1 &&
    (!r.courseId || r.courseId === id) &&
    price >= r.minimum
      ? r.percent
        ? Math.min(r.cap, Math.floor((price * r.value) / 100))
        : r.value
      : 0;
  return (
    <>
      <div className="form27">
        <label>
          Mã giảm giá
          <input value={code} onChange={(e) => set(e.target.value)} />
        </label>
        <div>
          Khóa học
          <Pick
            value={id}
            items={{
              '': 'Chọn khóa học',
              ...Object.fromEntries(courses.map((c) => [c.id, c.title])),
            }}
            onPick={pick}
          />
        </div>
      </div>
      <p>Học phí {money(price)}</p>
      {cut && price - cut >= 5000 ? (
        <p>
          Giảm {money(cut)} · Thanh toán{' '}
          <b className="amt24">{money(price - cut)}</b>
        </p>
      ) : (
        <p>Chọn khóa học và mã hợp lệ, số tiền còn lại từ 5.000 ₫.</p>
      )}
      <small>
        Mô phỏng trước khi kiểm tra lượt riêng của học viên. Không tạo đơn hàng.
      </small>
    </>
  );
}

function Pick({
  items,
  value,
  onPick,
}: {
  items: Record<string, string>;
  value: string;
  onPick: (v: string) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null),
    menu = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = () => menu.current?.hidePopover();
    const scroll = (e: Event) => {
      if (e.target !== menu.current) close();
    };
    window.addEventListener('resize', close);
    document.addEventListener('scroll', scroll, true);
    return () => {
      window.removeEventListener('resize', close);
      document.removeEventListener('scroll', scroll, true);
    };
  }, [open]);
  function positionMenu() {
    const b = trigger.current,
      m = menu.current;
    if (!b || !m) return;
    if (m.matches(':popover-open')) return;
    const r = b.getBoundingClientRect(),
      below = innerHeight - r.bottom - 14,
      above = r.top - 14;
    const up =
      below < Math.min(260, Object.keys(items).length * 48 + 16) &&
      above > below;
    const width = Math.min(innerWidth - 24, Math.max(190, r.width));
    Object.assign(m.style, {
      width: width + 'px',
      left: Math.max(12, Math.min(innerWidth - width - 12, r.left)) + 'px',
      top: up ? 'auto' : r.bottom + 5 + 'px',
      bottom: up ? innerHeight - r.top + 5 + 'px' : 'auto',
      maxHeight: Math.min(260, up ? above : below) + 'px',
    });
  }
  return (
    <div className="select27">
      <button
        ref={trigger}
        type="button"
        className="filter24"
        aria-expanded={open}
        popoverTarget={menuId}
        onClick={positionMenu}
        title={items[value]}
      >
        <span>{items[value]}</span>
        <Icon n="down" />
      </button>
      <div
        id={menuId}
        popover="auto"
        ref={menu}
        className="options27"
        onToggle={(e) => setOpen(e.currentTarget.matches(':popover-open'))}
      >
        {Object.entries(items).map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={k === value}
            onClick={() => {
              menu.current?.hidePopover();
              onPick(k);
              trigger.current?.focus({ preventScroll: true });
            }}
          >
            {label}
            {k === value && <span aria-hidden>✓</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
