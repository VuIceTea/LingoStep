'use client';
import { positionMenu } from '../menu-position';
import {
  useEffect,
  useState,
  useRef,
  type CSSProperties,
  type FormEvent,
} from 'react';
import { Icon } from '../icons';
import '../analytics/analytics.css';
import './orders.css';
const api = '/api/auth/admin-orders';
const methods: Record<string, string> = {
  bank: 'Chuyển khoản',
  momo: 'MoMo',
  vnpay: 'VNPay',
};
const labels: Record<string, string> = {
  paid: 'Đã thanh toán',
  pending: 'Chờ thanh toán',
  failed: 'Thất bại',
  refunded: 'Đã hoàn tiền',
  partial: 'Hoàn một phần',
};
const actions: Record<string, string> = {
  create: 'Tạo đơn hàng',
  paid: 'Xác nhận đã thu',
  failed: 'Ghi nhận thất bại',
  refund: 'Ghi nhận hoàn tiền',
};
const tabs = ['Đơn hàng', 'Giao dịch', 'Lịch sử hoàn tiền'];
type Tx = {
  id: string;
  reference: string;
  kind: string;
  amount: number;
  reason: string;
  created_at: string;
};
type Order = {
  id: string;
  user: { email: string; display_name: string };
  title: string;
  amount: number;
  status: string;
  method: string;
  created_at: string;
  refunded: number;
  transactions: Tx[];
};
type Result = {
  stats: {
    orders: number;
    paid: number;
    pending: number;
    refund: number;
    paidCount: number;
    pendingCount: number;
    refundCount: number;
  };
  total: number;
  courses: { id: string; title: string; price: number }[];
  rows: {
    order: Order;
    status: string;
    date: string;
    reference: string;
    reason: string;
    amount: number;
  }[];
};
const money = (n: number) => n.toLocaleString('vi-VN') + ' ₫',
  code = (o: Order) => 'LS-' + o.id.slice(0, 8).toUpperCase(),
  date = (v: string) =>
    new Date(v).toLocaleString('vi-VN', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'Asia/Ho_Chi_Minh',
    });
const colors = [
  ['#007557', '#dbf7eb'],
  ['#975309', '#fff2d8'],
  ['#c22440', '#ffe8ed'],
  ['#6740c7', '#eee8ff'],
  ['#205ca8', '#e2efff'],
];
function Tag({ status, tab = 0 }: { status: string; tab?: number }) {
  const c = colors[Object.keys(labels).indexOf(status)];
  return (
    <span
      className="tag24"
      style={{ '--fg': c[0], '--bg': c[1] } as CSSProperties}
    >
      {tab === 2
        ? status === 'refunded'
          ? 'Toàn phần'
          : 'Một phần'
        : tab === 1 && status === 'paid'
          ? 'Thành công'
          : labels[status]}
    </span>
  );
}
export function Pick({
  items,
  value,
  onPick,
  calendar = false,
}: {
  items: Record<string, string>;
  value: string;
  onPick: (v: string) => void;
  calendar?: boolean;
}) {
  const [open, set] = useState(false);
  return (
    <div
      className="picks"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) set(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') set(false);
      }}
    >
      <button
        type="button"
        className={calendar ? 'btn' : 'filter24'}
        aria-expanded={open}
        onClick={() => set(!open)}
      >
        {calendar && <Icon n="cal23" />}
        {items[value] || items['']}
        <Icon n="down" />
      </button>
      {open && (
        <div ref={positionMenu} className="pop">
          {Object.entries(items).map(([k, v]) => (
            <button
              type="button"
              key={k}
              className={value === k ? 'on' : ''}
              onClick={() => {
                set(false);
                onPick(k);
              }}
            >
              {v}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export default function Orders() {
  const [source, setSource] = useState('real'),
    [days, range] = useState('30'),
    [tab, select] = useState(0),
    [method, filter] = useState(''),
    [status, choose] = useState(''),
    [q, search] = useState(''),
    [page, go] = useState(1),
    [data, set] = useState<Result>(),
    [rev, refresh] = useState(0),
    [err, error] = useState(''),
    [busy, lock] = useState(false),
    [order, show] = useState<Order>(),
    [mode, action] = useState(''),
    [course, pick] = useState(''),
    [pay, via] = useState('bank'),
    [message, warn] = useState(''),
    [newId, init] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const params = new URLSearchParams({
    days,
    source,
    tab: ['orders', 'transactions', 'refunds'][tab],
    page: String(page),
    q,
    ...(method && { method }),
    ...(status && { status }),
  }).toString();
  useEffect(() => {
    function find(e: Event) {
      search(String((e as CustomEvent).detail).slice(0, 200));
      go(1);
    }
    window.addEventListener('admin-search', find);
    return () => window.removeEventListener('admin-search', find);
  }, []);
  useEffect(() => {
    let controller = new AbortController();
    set(undefined);
    error('');
    const timer = setTimeout(async () => {
      try {
        const r = await fetch(api + '?' + params, {
          signal: controller.signal,
        });
        if (!r.ok)
          throw Error(
            r.status === 403
              ? 'Cần bật quyền Đơn hàng và thanh toán cho Admin.'
              : 'Không tải được danh sách.',
          );
        const result: Result = await r.json();
        if (!controller.signal.aborted) {
          if (!result.rows.length && page > 1) go(1);
          else set(result);
        }
      } catch (e) {
        if (!controller.signal.aborted) error((e as Error).message);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [params, rev, page]);
  function open(o?: Order) {
    show(o);
    action(o ? '' : 'create');
    warn('');
    pick('');
    via('bank');
    init(crypto.randomUUID());
    dialog.current?.showModal();
  }
  function reset() {
    go(1);
    choose('');
    filter('');
    search('');
    range('30');
  }
  const selected = data?.courses.find((c) => c.id === course),
    left = order ? order.amount - order.refunded : 0,
    s = data?.stats;
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget);
    const input =
      mode === 'create'
        ? {
            id: newId,
            email: String(f.get('email')).trim(),
            course,
            amount: selected?.price,
            method: pay,
          }
        : {
            id: order?.id,
            reference: f.get('ref'),
            ...(mode !== 'paid' && { reason: f.get('reason') }),
            ...(mode === 'paid' && { amount: order?.amount }),
            ...(mode === 'refund' && {
              remaining: left,
              amount: Number(f.get('amount')),
            }),
          };
    lock(true);
    warn('');
    try {
      const r = await fetch(api, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...input, kind: mode }),
      });
      if (!r.ok) {
        const b = await r.json().catch(() => null);
        throw Error(
          typeof b?.message === 'string'
            ? b.message
            : r.status === 409
              ? 'Mã đối soát đã dùng hoặc đơn đã thay đổi.'
              : r.status === 404
                ? 'Kiểm tra tài khoản học viên và học phí.'
                : 'Vui lòng kiểm tra thông tin đã nhập.',
        );
      }
      dialog.current?.close();
      if (mode === 'create') {
        reset();
        select(0);
      }
      refresh((x) => x + 1);
    } catch (e) {
      warn((e as Error).message);
    } finally {
      lock(false);
    }
  }
  async function download() {
    lock(true);
    try {
      const r = await fetch(api + '?excel=1&' + params);
      if (!r.ok) throw Error();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(await r.blob());
      a.download = 'LingoStep-' + source + '-' + tabs[tab] + '.xlsx';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch {
      error('Không thể xuất Excel.');
    } finally {
      lock(false);
    }
  }
  return (
    <main id="reports" className="orders24">
      <div className="title">
        <div>
          <h1>Đơn hàng và thanh toán</h1>
          <p>Tra cứu đơn hàng, đối chiếu giao dịch và theo dõi hoàn tiền.</p>
        </div>
        <div className="r23">
          <div className="seg20" aria-label="Nguồn giao dịch">
            {['real', 'sandbox'].map((v) => (
              <button
                key={v}
                aria-pressed={source === v}
                onClick={() => {
                  setSource(v);
                  choose('');
                  filter('');
                  search('');
                  go(1);
                }}
              >
                {v === 'real' ? 'Thực thu' : 'Sandbox'}
              </button>
            ))}
          </div>
          <Pick
            calendar
            items={{ 7: '7 ngày qua', 30: '30 ngày qua', 90: '90 ngày qua' }}
            value={days}
            onPick={(v) => {
              range(v);
              go(1);
            }}
          />
          <button
            className="btn"
            disabled={!data || busy}
            hidden={source === 'sandbox'}
            onClick={() => open()}
          >
            + Tạo đơn
          </button>
          <button
            className="btn solid"
            disabled={!data || busy}
            onClick={download}
          >
            <Icon n="download" />
            Xuất Excel
          </button>
        </div>
      </div>
      {err && (
        <p className="err24">
          {err}{' '}
          <button className="b24" onClick={() => refresh((v) => v + 1)}>
            Thử lại
          </button>
        </p>
      )}
      <div className="rack">
        {['Tổng đơn hàng', 'Đã thu', 'Chờ thanh toán', 'Đã hoàn tiền'].map(
          (label, i) => (
            <section
              key={label}
              style={
                {
                  '--t': ['#7651d5', '#008568', '#db790e', '#ce3653'][i],
                } as CSSProperties
              }
            >
              <div className="k">
                <i>
                  <Icon
                    n={
                      (['receipt24', 'cash23', 'clock24', 'return24'] as const)[
                        i
                      ]
                    }
                  />
                </i>
                {label}
              </div>
              <strong>
                {s
                  ? [
                      s.orders,
                      money(s.paid),
                      money(s.pending),
                      money(s.refund),
                    ][i]
                  : '—'}
              </strong>
              <small>
                {s &&
                  [
                    'Đơn tạo trong kỳ',
                    s.paidCount + ' giao dịch thành công',
                    s.pendingCount + ' đơn đang chờ',
                    s.refundCount + ' lượt hoàn tiền',
                  ][i]}
              </small>
            </section>
          ),
        )}
      </div>
      <section>
        <div className="r23">
          <div className="tabs24">
            {tabs.map((t, i) => (
              <button
                key={t}
                className={tab === i ? 'sel24' : ''}
                onClick={() => {
                  select(i);
                  choose('');
                  go(1);
                }}
              >
                {t}
              </button>
            ))}
          </div>
          <div className="orderControls24">
            {source === 'real' ? (
              <Pick
                items={{
                  '': 'Phương thức',
                  ...methods,
                }}
                value={method}
                onPick={(v) => {
                  filter(v);
                  go(1);
                }}
              />
            ) : (
              <span className="b24">VNPay Sandbox</span>
            )}
            <Pick
              items={{
                '': 'Trạng thái',
                ...(tab === 2
                  ? { refunded: 'Toàn phần', partial: 'Một phần' }
                  : tab === 1
                    ? { paid: 'Thành công', failed: 'Thất bại' }
                    : labels),
              }}
              value={status}
              onPick={(v) => {
                choose(v);
                go(1);
              }}
            />
          </div>
        </div>
        <input
          className="search24"
          type="search"
          placeholder="Tìm mã đơn, email, học viên…"
          maxLength={200}
          value={q}
          onChange={(e) => {
            search(e.target.value);
            go(1);
          }}
        />
        <div className="scroll23">
          <table>
            <thead>
              <tr>
                {[
                  tab ? 'Mã giao dịch' : 'Mã đơn',
                  'Học viên',
                  tab ? 'Mã đơn' : 'Khóa học',
                  'Số tiền',
                  tab === 2 ? 'Lý do' : 'Phương thức',
                  'Trạng thái',
                  'Chi tiết',
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data?.rows.map(
                ({ order: o, reference, reason, date: t, amount, status }) => (
                  <tr key={reference || o.id} onClick={() => open(o)}>
                    <td>
                      <span className="code24">{reference || code(o)}</span>
                      <small>{date(t)}</small>
                    </td>
                    <td>
                      <div className="student24">
                        <i style={{ background: '#e0f7ef', color: '#00775b' }}>
                          {o.user.display_name
                            .split(' ')
                            .slice(-2)
                            .map((x) => x[0])
                            .join('')}
                        </i>
                        <div>
                          <b>{o.user.display_name}</b>
                          <small>{o.user.email}</small>
                        </div>
                      </div>
                    </td>
                    <td>{tab ? code(o) : o.title}</td>
                    <td className="amount">{money(amount)}</td>
                    <td>
                      {reason && tab === 2
                        ? reason
                        : o.method === 'vnpay_test'
                          ? 'VNPay Sandbox'
                          : methods[o.method]}
                    </td>
                    <td>
                      <Tag status={status} tab={tab} />
                    </td>
                    <td>
                      <button className="eye24" aria-label={'Xem ' + code(o)}>
                        <Icon n="eye" />
                      </button>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
          {!data?.rows.length && (
            <p>{data ? 'Không có kết quả phù hợp.' : !err && 'Đang tải…'}</p>
          )}
        </div>
        <div className="r23">
          <small>
            {data?.total ?? 0} kết quả · Trang {page}
          </small>
          <div className="orderControls24">
            {!!data && data.total > 12 && (
              <>
                <button
                  className="b24"
                  disabled={page === 1}
                  onClick={() => go(page - 1)}
                >
                  Trước
                </button>
                <button
                  className="b24"
                  disabled={page * 12 >= data.total}
                  onClick={() => go(page + 1)}
                >
                  Sau
                </button>
              </>
            )}
            <button className="b24" onClick={reset}>
              <Icon n="reset" />
              Đặt lại bộ lọc
            </button>
          </div>
        </div>
      </section>
      <p className="note24">
        {source === 'sandbox'
          ? 'VNPay Sandbox · Các giao dịch này chỉ dùng để kiểm thử, không tính vào thực thu.'
          : 'Thực thu · Chỉ hiển thị đơn hàng ngoài Sandbox. Quản lý quyền học tại Ghi danh học viên.'}
      </p>
      <dialog
        ref={dialog}
        id="order24"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <div className="r23">
          <h2>
            {actions[mode] || 'Chi tiết đơn ' + (order ? code(order) : '')}
          </h2>
          <button
            className="b24"
            aria-label="Đóng"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </div>
        {order && (
          <>
            <div className="info24">
              {[
                ['Học viên', order.user.display_name],
                ['Email', order.user.email],
                ['Khóa học', order.title],
                ['Ngày tạo', date(order.created_at)],
                [
                  'Phương thức',
                  order.method === 'vnpay_test'
                    ? 'VNPay Sandbox'
                    : methods[order.method],
                ],
              ].map(([k, v]) => (
                <div key={k} className="pair24">
                  <span>{k}</span>
                  <b>{v}</b>
                </div>
              ))}
              <div className="pair24">
                <span>Trạng thái</span>
                <Tag status={order.status} />
              </div>
            </div>
            <div className="pair24">
              <span>Giá trị đơn</span>
              <b className="amt24">{money(order.amount)}</b>
            </div>
            <div className="pair24">
              <span>Đã hoàn</span>
              <b className="amt24">{money(order.refunded)}</b>
            </div>
            <div className="pair24">
              <span>Thực thu</span>
              <b className="amt24">
                {money(['paid', 'partial'].includes(order.status) ? left : 0)}
              </b>
            </div>
            {!mode && (
              <>
                <h3>Giao dịch và lịch sử hoàn tiền</h3>
                {order.transactions.map((t) => (
                  <div key={t.id} className="line24">
                    <div className="pair24">
                      <b>
                        {t.kind === 'refund' ? 'Hoàn tiền' : labels[t.kind]}
                      </b>
                      <b className="amt24">{money(t.amount)}</b>
                    </div>
                    {t.reference} · {date(t.created_at)}
                    <small>{t.reason}</small>
                  </div>
                ))}
                {!order.transactions.length && (
                  <small>Chưa ghi nhận giao dịch.</small>
                )}
                <div className="actions24">
                  {(order.method === 'vnpay_test'
                    ? []
                    : order.status === 'pending'
                      ? ['failed', 'paid']
                      : ['paid', 'partial'].includes(order.status)
                        ? ['refund']
                        : []
                  ).map((k) => (
                    <button
                      key={k}
                      className={'b24 ' + (k === 'paid' ? 'ok24' : 'danger24')}
                      onClick={() => {
                        action(k);
                        warn('');
                      }}
                    >
                      {actions[k]}
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}
        {mode && (
          <form key={mode + newId} onSubmit={save}>
            {mode === 'create' ? (
              <>
                <label>
                  Email học viên
                  <input name="email" type="email" required />
                </label>
                <Pick
                  value={course}
                  items={{
                    '': 'Chọn khóa học',
                    ...Object.fromEntries(
                      (data?.courses || []).map((c) => [c.id, c.title]),
                    ),
                  }}
                  onPick={pick}
                />
                {!data?.courses.length && (
                  <small>Chưa có khóa học trả phí đang xuất bản.</small>
                )}
                <div className="pair24">
                  <span>Học phí</span>
                  <b className="amt24">
                    {selected ? money(selected.price) : '—'}
                  </b>
                </div>
                <Pick value={pay} onPick={via} items={methods} />
              </>
            ) : (
              <>
                {mode === 'refund' && (
                  <label>
                    Số tiền đã hoàn (tối đa {money(left)})
                    <input
                      name="amount"
                      type="number"
                      required
                      min={1}
                      max={left}
                      defaultValue={left}
                    />
                  </label>
                )}
                <label>
                  Mã giao dịch {mode === 'refund' ? 'hoàn tiền' : ''}
                  <input
                    name="ref"
                    required
                    minLength={3}
                    maxLength={80}
                    pattern="[A-Za-z0-9][A-Za-z0-9_.:\/\-]{2,79}"
                    placeholder="Mã đối soát từ ngân hàng hoặc ví"
                  />
                </label>
                {mode !== 'paid' && (
                  <label>
                    Lý do
                    <textarea required name="reason" maxLength={400} />
                  </label>
                )}
                <small>
                  Chỉ xác nhận sau khi đã đối chiếu giao dịch. Thao tác này
                  không chuyển tiền.
                </small>
              </>
            )}
            {message && (
              <p role="alert" className="err24">
                {message}
              </p>
            )}
            <div className="actions24">
              <button
                className="b24"
                type="button"
                disabled={busy}
                onClick={() => (order ? action('') : dialog.current?.close())}
              >
                {order ? 'Quay lại' : 'Hủy'}
              </button>
              <button
                disabled={busy || (mode === 'create' && !selected)}
                className={'b24 ' + (mode === 'refund' ? 'danger24' : 'ok24')}
              >
                {busy ? 'Đang lưu…' : actions[mode]}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </main>
  );
}
