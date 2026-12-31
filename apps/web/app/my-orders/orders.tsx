'use client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Header } from '../home/header';
import { Footer } from '../home/footer';
import { Panel } from '../home/panel';
import { policies } from '../home/policies';
import { StudentDialog } from '../student/dialog';
import { loadAccount, request, type Account } from '../student/client';
import '../student/student.css';
import './orders.css';

const states = {
  paid: 'Thành công',
  failed: 'Thất bại',
  pending: 'Đang xử lý',
  expired: 'Hết hạn',
  partial: 'Hoàn một phần',
  refunded: 'Đã hoàn tiền',
};
type Order = {
  id: string;
  method: string;
  created_at: string;
  amount: number;
  refunded: number;
  title: string;
  course_id: string;
  course: { slug: string; cover: string | null };
  status: keyof typeof states;
  hasAccess: boolean;
  transactions: {
    reference: string;
    kind: string;
    amount: number;
    created_at: string;
  }[];
};
const methods: Record<string, string> = {
  vnpay_test: 'VNPay Sandbox',
  vnpay: 'VNPay',
  momo: 'MoMo',
  bank: 'Chuyển khoản',
};
const path = 'payments/vnpay/orders';
const money = (v: number) => v.toLocaleString('vi-VN') + ' ₫';
const stamp = (d: string) =>
  new Date(d).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    timeStyle: 'short',
    dateStyle: 'medium',
  });
const code = (o: Order) => 'LS-' + o.id.slice(0, 8).toUpperCase();
const statusIndex = (o: Order) =>
  o.status === 'paid'
    ? 0
    : o.status === 'pending'
      ? 2
      : o.status === 'partial' || o.status === 'refunded'
        ? 3
        : 1;
function color(o: Order) {
  const i = statusIndex(o);
  return {
    '--tone': ['#008563', '#c62744', '#9c5907', '#6740c7'][i],
    '--light': ['#34d4a6', '#ff837c', '#ffba45', '#b59cff'][i],
    '--pale': ['#dbf8ed', '#ffeaeb', '#fff0d5', '#eee8ff'][i],
  } as CSSProperties;
}
function Icon({ i }: { i: number }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d={
          [
            'M5 12l5 5L20 6',
            'M6 6l12 12M6 18 18 6',
            'M12 6v6l4 2M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
            'M9 4 3 10l6 6M3 10h11a6 6 0 0 1 0 12h-3',
            'M4 12h16m-6-6 6 6-6 6',
            'M4 4v6h6M5 10a8 8 0 1 1 0 6',
            'M5 3h14v18l-3-2-4 2-4-2-3 2zM9 9h6M9 13h5',
            'M12 11v6M12 7v.5M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
          ][i]
        }
      />
    </svg>
  );
}
function Badge({ o }: { o: Order }) {
  return (
    <span style={color(o)} className="pill">
      <Icon i={statusIndex(o)} />
      {states[o.status]}
    </span>
  );
}
function Course({ o }: { o: Order }) {
  return (
    <div className="course26">
      <img alt="" src={'/home/' + (o.course.cover || 'office') + '.webp'} />
      <div>
        <b>{o.title}</b>
        <small>
          {code(o)}　·　{stamp(o.created_at)}
        </small>
      </div>
    </div>
  );
}
function History({ rows }: { rows: Order[] }) {
  const [q, search] = useState(''),
    [filter, choose] = useState(''),
    [size, setSize] = useState(10);
  const list = rows.filter(
    (o) =>
      (!filter || o.status === filter) &&
      [code(o), o.id, o.title, ...o.transactions.map((t) => t.reference)]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  return (
    <>
      <div className="crumb">
        <a href="/">Trang chủ</a>　›　Đơn hàng của tôi
      </div>
      <section className="banner26">
        <h1>
          Đơn hàng <em>của tôi</em>
        </h1>
        <p>Tra cứu thanh toán và tiếp tục học các khóa đã đăng ký.</p>
      </section>
      <div className="row26 tools26">
        <div className="row26">
          {Object.entries({ '': 'Tất cả', ...states })
            .filter(
              ([k]) =>
                ['', 'paid', 'pending', 'failed'].includes(k) ||
                rows.some((o) => o.status === k),
            )
            .map(([k, v]) => (
              <button
                aria-pressed={filter === k}
                className={filter === k ? 'active' : ''}
                key={k}
                onClick={() => {
                  choose(k);
                  setSize(10);
                }}
              >
                {v}
              </button>
            ))}
        </div>
        <input
          type="search"
          aria-label="Tìm đơn hàng"
          placeholder="Tìm mã đơn, tên khóa học…"
          value={q}
          onChange={(e) => {
            search(e.target.value);
            setSize(10);
          }}
        />
      </div>
      {list.slice(0, size).map((o) => (
        <article key={o.id} className="item26">
          <Course o={o} />
          <div>
            <b className="cash">{money(o.amount)}</b>
            <small>{methods[o.method]}</small>
          </div>
          <div>
            <Badge o={o} />
          </div>
          <button
            onClick={() => location.assign('/payments/vnpay?order=' + o.id)}
          >
            Xem chi tiết <Icon i={4} />
          </button>
        </article>
      ))}
      {size < list.length && (
        <button onClick={() => setSize(size + 10)}>Xem thêm</button>
      )}
      {!list.length && (
        <article>
          {rows.length
            ? 'Không tìm thấy đơn hàng phù hợp.'
            : 'Bạn chưa có đơn hàng.'}{' '}
          <a href="/courses">Khám phá khóa học →</a>
        </article>
      )}
    </>
  );
}
function Receipt({
  o,
  refresh,
  checking,
}: {
  o: Order;
  refresh: () => void;
  checking: boolean;
}) {
  const [starting, start] = useState(false),
    [failure, fail] = useState('');
  async function tryAgain() {
    if (starting) return;
    start(true);
    try {
      const { url } = await request<{ url: string }>(
        'payments/vnpay/checkout',
        'POST',
        { courseId: o.course_id, amount: o.amount },
      );
      if (new URL(url).origin !== 'https://sandbox.vnpayment.vn') throw Error();
      location.assign(url);
    } catch {
      fail(
        'Chưa tạo được giao dịch mới. Vui lòng kiểm tra học phí và trạng thái khóa học.',
      );
      start(false);
    }
  }
  const pending = o.status === 'pending',
    sandbox = o.method === 'vnpay_test',
    retry = sandbox && !o.hasAccess && ['failed', 'expired'].includes(o.status);
  const title = {
    paid: 'Thanh toán thành công',
    pending: 'Đang xử lý thanh toán',
    failed: 'Thanh toán thất bại',
    expired: 'Đơn hàng đã hết hạn',
    partial: 'Đã hoàn một phần học phí',
    refunded: 'Đã hoàn tiền',
  }[o.status];
  const note = {
    paid: o.hasAccess
      ? 'Bạn đã được ghi danh. Bạn có thể vào học ngay.'
      : 'Đã ghi nhận thanh toán. Vui lòng liên hệ hỗ trợ nếu bạn chưa có quyền học.',
    failed:
      'Giao dịch chưa hoàn tất. Nếu đã bị trừ tiền, hãy liên hệ hỗ trợ trước khi thử lại.',
    expired:
      'Đã hết thời gian thanh toán. Kiểm tra giao dịch trước khi tạo đơn mới.',
    pending: sandbox
      ? 'LingoStep đang chờ VNPay xác nhận. Bạn không cần thanh toán lại.'
      : 'Đơn đang chờ xác nhận thanh toán.',
    partial: 'Xem chi tiết khoản hoàn bên dưới.',
    refunded: 'Học phí đã được hoàn lại toàn bộ.',
  }[o.status];
  return (
    <article className="receipt" style={color(o)}>
      <div className="hero">
        <div className="mark">
          <Icon i={statusIndex(o)} />
        </div>
        <h1 role="status">{title}</h1>
        <p>{note}</p>
      </div>
      <Course o={o} />
      <div className="details">
        <div className="row26">
          <span className="muted">Trạng thái</span>
          <Badge o={o} />
        </div>
        <div className="row26">
          <span className="muted">Phương thức</span>
          <b>{methods[o.method]}</b>
        </div>
        {o.transactions.map((t) => (
          <div className="row26" key={t.reference}>
            <span className="muted">
              {t.kind === 'refund'
                ? 'Hoàn tiền · ' + money(t.amount)
                : 'Mã giao dịch'}
            </span>
            <b>{t.reference}</b>
          </div>
        ))}
        <div className="row26">
          <span className="muted">
            {o.status === 'paid' ? 'Đã thanh toán' : 'Giá trị đơn hàng'}
          </span>
          <b className="cash">{money(o.amount)}</b>
        </div>
        {o.refunded > 0 && (
          <div className="row26">
            <span className="muted">Đã hoàn</span>
            <b className="cash">{money(o.refunded)}</b>
          </div>
        )}
      </div>
      <div className="actions26">
        <button onClick={() => location.assign('/my-orders')}>
          <Icon i={6} /> Lịch sử đơn hàng
        </button>
        <button
          className="primary"
          disabled={checking || starting}
          onClick={() =>
            pending
              ? refresh()
              : retry
                ? tryAgain()
                : location.assign(
                    o.hasAccess
                      ? '/learn/' + o.course_id
                      : '/courses/' + o.course.slug,
                  )
          }
        >
          {pending
            ? checking
              ? 'Đang kiểm tra…'
              : 'Kiểm tra trạng thái'
            : o.hasAccess
              ? 'Vào học ngay'
              : retry
                ? 'Thử thanh toán lại'
                : 'Về khóa học'}
          <Icon i={pending || retry ? 5 : 4} />
        </button>
      </div>
      {failure && (
        <p role="alert">
          {failure} <a href={'/courses/' + o.course.slug}>Xem khóa học</a>
        </p>
      )}
      {sandbox && (
        <small className="notice">
          <Icon i={7} />
          VNPay Sandbox · Không thu tiền thật
        </small>
      )}
    </article>
  );
}

export default function Orders({ result = false }: { result?: boolean }) {
  const [user, setUser] = useState<Account | null>(null),
    [rows, setRows] = useState<Order[]>(),
    [panel, setPanel] = useState(''),
    elapsed = useRef(0),
    [error, warn] = useState(''),
    [rev, reload] = useState(0),
    [checking, setBusy] = useState(false);
  const student = !!user?.roles.includes('student');
  function open(n: string) {
    if (['login', 'register', 'settings'].includes(n)) location.assign('/' + n);
    else setPanel(n);
  }
  useEffect(() => {
    let stopped = false,
      timer: ReturnType<typeof setTimeout> | undefined;
    async function run() {
      setBusy(true);
      warn('');
      try {
        const u = await loadAccount();
        if (stopped) return;
        setUser(u);
        if (!u || !u.roles.includes('student')) {
          setRows(undefined);
          warn(
            'Hãy đăng nhập bằng tài khoản học viên đã đặt đơn để xem thông tin.',
          );
          return;
        }
        if (!result) {
          const list = await request<Order[]>(path);
          if (!stopped) setRows(list);
          return;
        }
        const q = new URLSearchParams(location.search);
        const id = (q.get('vnp_TxnRef') || q.get('order') || '').replace(
          /^([a-f0-9]{8})([a-f0-9]{4})([a-f0-9]{4})([a-f0-9]{4})([a-f0-9]{12})$/i,
          '$1-$2-$3-$4-$5',
        );
        if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) {
          warn('Mã đơn hàng không hợp lệ.');
          return;
        }
        if (q.has('vnp_TxnRef'))
          window.history.replaceState(null, '', '/payments/vnpay?order=' + id);
        async function poll(count: number) {
          try {
            const o = await request<Order>(path + '/' + id);
            if (stopped) return;
            setRows([o]);
            if (
              o.status === 'pending' &&
              o.method === 'vnpay_test' &&
              count < 15
            )
              timer = setTimeout(() => void poll(count + 1), 3000);
          } catch (e) {
            if (!stopped)
              warn(
                e instanceof Error && e.message === 'Không tìm thấy nội dung.'
                  ? 'Không tìm thấy đơn hàng trong tài khoản này. Hãy kiểm tra tài khoản đã dùng khi thanh toán.'
                  : 'Chưa kiểm tra được đơn hàng. Hãy thử lại trước khi thanh toán tiếp.',
              );
          }
        }
        await poll(0);
      } catch {
        if (!stopped) warn('Không tải được dữ liệu. Vui lòng thử lại.');
      } finally {
        if (!stopped) setBusy(false);
      }
    }
    void run();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [result, rev]);
  const refresh = () => reload((v) => v + 1);
  return (
    <div id={student ? 'student' : undefined}>
      <Header open={open} user={user} settings={student} />
      <main id="studentOrders">
        {error ? (
          <article className="receipt">
            <h2 role="alert">{error}</h2>
            <div className="actions26">
              <button onClick={refresh}>Thử lại</button>
              <button
                className="primary"
                onClick={() =>
                  location.assign(
                    student ? '/my-orders' : user ? '/' : '/login',
                  )
                }
              >
                {student
                  ? 'Lịch sử đơn hàng'
                  : user
                    ? 'Trang chủ'
                    : 'Đăng nhập'}
              </button>
            </div>
          </article>
        ) : !rows ? (
          <p role="status">Đang tải đơn hàng…</p>
        ) : result ? (
          <Receipt o={rows[0]} refresh={refresh} checking={checking} />
        ) : (
          <History rows={rows} />
        )}
      </main>
      <Footer student={student} open={open} />
      {panel &&
        (student && user && !Object.hasOwn(policies, panel) ? (
          <StudentDialog
            key={panel}
            name={panel}
            open={open}
            refresh={async () => {}}
            account={user}
            elapsed={elapsed}
          />
        ) : (
          <Panel name={panel} open={open} signedIn={!!user} />
        ))}
    </div>
  );
}
