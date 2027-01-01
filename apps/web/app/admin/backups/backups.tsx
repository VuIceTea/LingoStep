'use client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Icon } from '../icons';
import '../analytics/analytics.css';
import '../orders/orders.css';
import './backups.css';
const url = '/api/auth/admin-backups';
const scopes = {
    db: 'Cơ sở dữ liệu',
    all: 'Toàn hệ thống',
    media: 'Tệp media',
  },
  freq = { day: 'Hằng ngày', week: 'Mỗi thứ Hai', month: 'Ngày 1 hằng tháng' };
type Scope = keyof typeof scopes;
type Plan = {
  enabled: boolean;
  scope: Scope;
  hour: string;
  frequency: keyof typeof freq;
  keep: number;
};
type Row = {
  id: string;
  code: string;
  scope: Scope;
  actor: string;
  started: number;
  finished: number | null;
  bytes: number;
  state: 'done' | 'running' | 'failed';
  error: string;
  source: string | null;
  expired: number;
};
type Result = { plan: Plan; rows: Row[] };
const labels = {
  all: 'Tất cả bản sao',
  done: 'Thành công',
  running: 'Đang xử lý',
  failed: 'Thất bại',
};
const cards = [
  ['all', 'layers', '#7351d4', 'Tổng số bản sao'],
  ['done', 'shield', '#008568', 'Có thể khôi phục'],
  ['running', 'clock24', '#aa5607', 'Đang tạo bản sao'],
  ['failed', 'flag', '#c52a49', 'Cần kiểm tra'],
] as const;
const time = (n: number) =>
  new Date(n).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
function size(bytes: number) {
  return bytes
    ? bytes >= 1073741824
      ? (bytes / 1073741824).toFixed(2) + ' GB'
      : (bytes / 1048576).toFixed(2) + ' MB'
    : '—';
}
function badge(r: Row) {
  return (
    <span className={'badge31 ' + (r.expired ? 'expired' : r.state)}>
      {r.expired ? 'Hết hạn' : labels[r.state]}
    </span>
  );
}
export default function Backups() {
  const [data, set] = useState<Result>(),
    [filter, select] = useState('all'),
    [restore, tab] = useState(false),
    [page, go] = useState(0),
    [q, search] = useState(''),
    [mode, modeSet] = useState(''),
    [row, choose] = useState<Row>(),
    [error, fail] = useState(''),
    [busy, wait] = useState(false),
    [draft, edit] = useState<Plan>({
      enabled: false,
      scope: 'db',
      frequency: 'day',
      hour: '02:00',
      keep: 30,
    }),
    dlg = useRef<HTMLDialogElement>(null),
    seq = useRef(0);
  const p = data?.plan,
    rows = data?.rows ?? [],
    running = rows.some((r) => r.state === 'running');
  useEffect(() => {
    const find = (e: Event) => {
      search((e as CustomEvent<string>).detail.toLowerCase().trim());
      go(0);
    };
    window.addEventListener('admin-search', find);
    return () => window.removeEventListener('admin-search', find);
  }, []);
  useEffect(() => {
    if (busy) return;
    const ctrl = new AbortController();
    async function load() {
      const n = ++seq.current;
      try {
        const res = await fetch(url, {
          cache: 'no-store',
          signal: ctrl.signal,
        });
        if (!res.ok) throw Error();
        const json = await res.json();
        if (n === seq.current) set(json);
      } catch {
        if (!ctrl.signal.aborted) fail('Không tải được lịch sử sao lưu.');
      }
    }
    void load();
    const timer = setInterval(load, running ? 2000 : 15000);
    return () => {
      ctrl.abort();
      clearInterval(timer);
    };
  }, [running, busy]);
  function open(title: string, r?: Row) {
    if (!p) return;
    edit({ ...p, scope: r?.scope ?? p.scope });
    choose(r);
    modeSet(title);
    fail('');
    dlg.current?.showModal();
  }
  async function save(input: object) {
    wait(true);
    seq.current++;
    fail('');
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const d = await res.json();
      if (!res.ok)
        throw Error(
          typeof d.message === 'string'
            ? d.message
            : 'Yêu cầu không thành công.',
        );
      set(d);
      tab(
        mode === 'Khôi phục dữ liệu'
          ? true
          : mode === 'Sao lưu ngay'
            ? false
            : restore,
      );
      go(0);
      select('all');
      dlg.current?.close();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const copies = rows.filter((r) => !r.source);
  const list = rows.filter(
    (r) =>
      !!r.source === restore &&
      (filter === 'all' || (r.state === filter && !r.expired)) &&
      (r.code + ' ' + r.actor + ' ' + scopes[r.scope])
        .toLowerCase()
        .includes(q),
  );
  const controls = (
    <>
      <label>Phạm vi sao lưu</label>
      <div className="group31">
        {(Object.keys(scopes) as Scope[]).map((s) => (
          <button
            type="button"
            key={s}
            className="filter24"
            aria-pressed={draft.scope === s}
            onClick={() => edit({ ...draft, scope: s })}
          >
            {scopes[s]}
          </button>
        ))}
      </div>
    </>
  );
  return (
    <main id="reports" className="orders24 backups31">
      <div className="title">
        <div>
          <h1>Sao lưu và khôi phục</h1>
          <p>Quản lý bản sao dữ liệu, lịch tự động và các lần khôi phục.</p>
        </div>
        <div className="r23">
          <button
            disabled={!p}
            className="btn"
            onClick={() => open('Lịch sao lưu tự động')}
          >
            <Icon n="cal23" />
            Đặt lịch
          </button>
          <button
            disabled={!p || running}
            className="btn solid"
            onClick={() => open('Sao lưu ngay')}
          >
            <Icon n="plus" />
            Sao lưu ngay
          </button>
        </div>
      </div>
      {error && !mode && <p role="alert">{error}</p>}
      <div className="rack">
        {cards.map(([key, icon, color, note]) => (
          <button
            key={key}
            aria-pressed={!restore && key === filter}
            style={{ '--t': color } as CSSProperties}
            onClick={() => {
              tab(false);
              select(key);
              go(0);
            }}
          >
            <span className="k">
              <i>
                <Icon n={icon} />
              </i>
              {labels[key]}
            </span>
            <strong>
              {data
                ? copies.filter(
                    (r) => key === 'all' || (r.state === key && !r.expired),
                  ).length
                : '—'}
            </strong>
            <small>{note}</small>
          </button>
        ))}
      </div>
      <section className="band31">
        <i>
          <Icon n="cal23" />
        </i>
        <div>
          <h2>
            Sao lưu tự động　
            <span className="badge31">
              {p ? (p.enabled ? 'Đang bật' : 'Đã tắt') : '…'}
            </span>
          </h2>
          {p && (
            <p>
              {scopes[p.scope]} · {freq[p.frequency]} lúc {p.hour} · Lưu trong{' '}
              {p.keep} ngày
            </p>
          )}
        </div>
        <button
          disabled={!p}
          className="btn"
          onClick={() => open('Lịch sao lưu tự động')}
        >
          <Icon n="edit" />
          Chỉnh sửa lịch
        </button>
      </section>
      <section>
        <div className="r23">
          <h2>Lịch sử hoạt động</h2>
          <div className="tabs24">
            {['Sao lưu', 'Khôi phục'].map((x, i) => (
              <button
                key={x}
                className={restore === !!i ? 'sel24' : ''}
                onClick={() => {
                  tab(!!i);
                  select('all');
                  go(0);
                }}
              >
                {x}
              </button>
            ))}
          </div>
        </div>
        <div className="tray31">
          <table>
            <thead>
              <tr>
                {[
                  'Bản sao',
                  'Thời gian',
                  'Thực hiện bởi',
                  'Dung lượng',
                  'Trạng thái',
                  'Thao tác',
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.slice(page * 5, page * 5 + 5).map((r) => (
                <tr key={r.id}>
                  <td>
                    <b>{r.code}</b>
                    <small>{scopes[r.scope]}</small>
                  </td>
                  <td>{time(r.started)}</td>
                  <td>{r.actor}</td>
                  <td>{size(r.bytes)}</td>
                  <td>{badge(r)}</td>
                  <td>
                    <div className="group31">
                      <button
                        className="eye24"
                        title="Chi tiết"
                        onClick={() => open('Chi tiết hoạt động', r)}
                      >
                        <Icon n="eye" />
                      </button>
                      {!restore && !r.expired && r.state !== 'running' && (
                        <button
                          className="eye24"
                          title={r.state === 'done' ? 'Khôi phục' : 'Thử lại'}
                          disabled={running}
                          onClick={() =>
                            open(
                              r.state === 'done'
                                ? 'Khôi phục dữ liệu'
                                : 'Sao lưu ngay',
                              r,
                            )
                          }
                        >
                          <Icon
                            n={r.state === 'done' ? 'history30' : 'reset'}
                          />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!list.length && (
            <p>{data ? 'Không có kết quả phù hợp.' : 'Đang tải…'}</p>
          )}
        </div>
        <div className="r23">
          <small>
            {list.length} kết quả · Trang {page + 1}
          </small>
          <div className="group31">
            <button
              className="filter24"
              disabled={!page}
              onClick={() => go(page - 1)}
            >
              Trước
            </button>
            <button
              className="filter24"
              disabled={page * 5 + 5 >= list.length}
              onClick={() => go(page + 1)}
            >
              Sau
            </button>
          </div>
        </div>
      </section>
      <dialog
        ref={dlg}
        onClose={() => {
          modeSet('');
          fail('');
        }}
      >
        <div className="r23">
          <h2>{mode}</h2>
          <button
            className="round"
            aria-label="Đóng"
            onClick={() => dlg.current?.close()}
          >
            <Icon n="close" />
          </button>
        </div>
        {mode && (
          <form
            key={mode}
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy)
                void save(
                  mode === 'Lịch sao lưu tự động'
                    ? { action: 'schedule', plan: draft }
                    : mode === 'Sao lưu ngay'
                      ? { action: 'backup', scope: draft.scope }
                      : {
                          action: 'restore',
                          id: row?.id,
                          confirm: new FormData(e.currentTarget).get('confirm'),
                        },
                );
            }}
          >
            {mode === 'Lịch sao lưu tự động' ? (
              <>
                <label>
                  <input
                    type="checkbox"
                    checked={draft.enabled}
                    onChange={(e) =>
                      edit({ ...draft, enabled: e.target.checked })
                    }
                  />{' '}
                  Bật sao lưu tự động
                </label>
                {controls}
                <label>Tần suất</label>
                <div className="group31">
                  {(Object.keys(freq) as Plan['frequency'][]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      className="filter24"
                      aria-pressed={draft.frequency === k}
                      onClick={() => edit({ ...draft, frequency: k })}
                    >
                      {freq[k]}
                    </button>
                  ))}
                </div>
                <label>
                  Giờ sao lưu (GMT+7)
                  <input
                    type="time"
                    required
                    value={draft.hour}
                    onChange={(e) => edit({ ...draft, hour: e.target.value })}
                  />
                </label>
                <label>Thời gian lưu bản tự động</label>
                <div className="group31">
                  {[7, 14, 30, 90].map((n) => (
                    <button
                      type="button"
                      key={n}
                      className="filter24"
                      aria-pressed={draft.keep === n}
                      onClick={() => edit({ ...draft, keep: n })}
                    >
                      {n} ngày
                    </button>
                  ))}
                </div>
              </>
            ) : mode === 'Sao lưu ngay' ? (
              controls
            ) : (
              row && (
                <>
                  <p>
                    <b>
                      {row.code} · {scopes[row.scope]}
                    </b>
                  </p>
                  <p>
                    {time(row.started)} · {row.actor} · {size(row.bytes)}
                  </p>
                  {mode === 'Khôi phục dữ liệu' ? (
                    <>
                      <p className="warn31">
                        Dữ liệu trong phạm vi đã chọn sẽ bị ghi đè. Hãy bật bảo
                        trì trước khi tiếp tục. Hệ thống sẽ tạo bản dự phòng
                        trước khi khôi phục.
                      </p>
                      <label>
                        Nhập {row.code} để xác nhận
                        <input
                          name="confirm"
                          required
                          pattern={row.code}
                          autoComplete="off"
                        />
                      </label>
                    </>
                  ) : (
                    <>
                      {badge(row)}
                      {row.finished && <p>Kết thúc lúc {time(row.finished)}</p>}
                      {row.error && <p role="alert">{row.error}</p>}
                    </>
                  )}
                </>
              )
            )}
            {error && <p role="alert">{error}</p>}
            {mode !== 'Chi tiết hoạt động' && (
              <div className="group31 actions31">
                <button
                  className="btn"
                  type="button"
                  onClick={() => dlg.current?.close()}
                >
                  Hủy
                </button>
                <button className="btn solid" disabled={busy}>
                  {mode === 'Sao lưu ngay'
                    ? 'Tạo bản sao'
                    : mode === 'Lịch sao lưu tự động'
                      ? 'Lưu lịch'
                      : 'Xác nhận khôi phục'}
                </button>
              </div>
            )}
          </form>
        )}
      </dialog>
    </main>
  );
}
