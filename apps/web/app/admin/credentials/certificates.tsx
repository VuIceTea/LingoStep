'use client';
import { useState, useEffect, useRef, type CSSProperties } from 'react';
import { Icon, type SymbolName } from '../icons';
import { Dropdown } from '../question-bank/dropdown';
import '../users/accounts.css';
import '../question-bank/bank.css';
import './certificates.css';
const endpoint = '/api/auth/admin-credentials';
const chains = {
  anchored: 'Đã xác thực',
  pending: 'Chờ xác thực',
  failed: 'Lỗi giao dịch',
  revoked: 'Đã ghi thu hồi',
  revoking: 'Chờ ghi thu hồi',
  unrecorded: 'Chưa ghi lên chuỗi',
};
const icons: Record<keyof typeof chains, SymbolName> = {
  anchored: 'shield',
  pending: 'time',
  failed: 'flag',
  revoked: 'revoke',
  revoking: 'time',
  unrecorded: 'layers',
};
const states = { issued: 'Đã cấp', revoked: 'Đã thu hồi' };
type Row = {
  id: string;
  name: string;
  email: string;
  code: string;
  course: string;
  date: string | null;
  chain: keyof typeof chains;
  revoked: boolean;
  revoker: string | null;
  reason: string | null;
  revokedAt: string | null;
  signature: boolean;
  chainId: string | null;
  contract: string | null;
  hash: string;
  jobs: {
    action: string;
    status: string;
    tx_hash: string | null;
    confirmed_at: string | null;
    next_retry_at: string | null;
    retry_count: number;
  }[];
};
type Data = {
  rows: Row[];
  total: number;
  stats: number[];
  courses: Record<string, string>;
};
type Eligible = {
  id: string;
  name: string;
  course: string;
  email: string;
  final: boolean;
};
type Result = {
  item: Row;
  live: 'anchored' | 'pending' | 'revoked' | 'unavailable' | 'not_checked';
  valid: boolean;
  enabled: boolean;
};
type Mode = 'detail' | 'issue' | 'lookup' | 'revoke';
async function api<T>(
  path: string,
  body?: object,
  signal?: AbortSignal,
): Promise<T> {
  const r = await fetch(endpoint + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal,
    cache: 'no-store',
  });
  if (!r.ok)
    throw Error(
      (
        {
          400: 'Kiểm tra dữ liệu và mã chứng chỉ.',
          401: 'Phiên đăng nhập đã hết hạn.',
          403: 'Cần quyền quản trị.',
          404: 'Không tìm thấy chứng chỉ hoặc đăng ký khóa học.',
          409: 'Điều kiện cấp hoặc trạng thái đã thay đổi. Hãy tải lại dữ liệu.',
          503: 'Dịch vụ chưa sẵn sàng. Kiểm tra máy chủ và cấu hình khóa ký.',
        } as Record<number, string>
      )[r.status] || 'Không thể kết nối đến dịch vụ chứng chỉ.',
    );
  return r.json();
}
const date = (x: string | null) =>
  x ? new Date(x).toLocaleDateString('vi-VN') : '—';
function Person({ r }: { r: Row }) {
  return (
    <>
      <span className={'face t' + (parseInt(r.id[0], 16) % 6)}>
        {r.name
          .trim()
          .split(/\s+/)
          .slice(-2)
          .map((x) => x[0])
          .join('')}
      </span>
      <div>
        {r.name}
        <small>{r.email}</small>
      </div>
    </>
  );
}
function Badge({ r }: { r: Row }) {
  return (
    <span className={'pill56 ' + (r.revoked ? 'red56' : '')}>
      {r.revoked ? states.revoked : states.issued}
    </span>
  );
}
function Round({
  label,
  icon,
  on,
  disabled = false,
}: {
  label: string;
  icon: SymbolName;
  on: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={'round ' + (icon === 'revoke' ? 'red56' : '')}
      disabled={disabled}
      aria-label={label}
      title={label}
      onClick={on}
    >
      <Icon n={icon} />
    </button>
  );
}
function Seal() {
  return (
    <svg width="72" height="82" viewBox="0 0 80 94" aria-hidden>
      <defs>
        <linearGradient id="gold56" x2=".7" y2="1">
          <stop stopColor="#ffe39d" />
          <stop offset="1" stopColor="#c77c16" />
        </linearGradient>
      </defs>
      <path
        fill="#008569"
        d="M18 49L8 92l16-9 9 10 7-36 8 36 9-10 16 9-12-43Z"
      />
      <circle cx="40" cy="36" r="35" fill="url(#gold56)" />
      <circle
        cx="40"
        cy="36"
        r="29"
        stroke="#fff4c4"
        strokeWidth="2"
        fill="none"
      />
      <path
        d="M40 14l7 14 16 2-12 11 3 16-14-8-14 8 3-16-12-11 16-2Z"
        fill="#fff8db"
      />
    </svg>
  );
}
const notice = (
  <p className="notice56">
    ⓘ Chứng chỉ do LingoStep cấp để ghi nhận việc hoàn thành khóa học, không
    thay thế chứng chỉ IELTS hoặc TOEIC chính thức.
  </p>
);
const liveText = {
  anchored: 'Đã ghi nhận',
  revoked: 'Đã ghi thu hồi',
  pending: 'Chưa ghi nhận',
  unavailable: 'Không kết nối được mạng hoặc cấu hình không khớp',
  not_checked: 'Chưa kiểm tra',
};
function Verification({ result }: { result: Result }) {
  const r = result.item;
  return (
    <>
      <div className="soft56">
        <div className="line56 apart56">
          <b>{r.name}</b>
          <Badge r={r} />
        </div>
        <p>{r.course}</p>
      </div>
      <div className="facts56">
        <span>Chữ ký điện tử</span>
        <b>{r.signature ? 'Hợp lệ' : 'Không xác minh được'}</b>
        <span>Trạng thái đã lưu</span>
        <b>{chains[r.chain]}</b>
        <span>Trên Blockchain</span>
        <b>
          {!result.enabled
            ? 'Chưa bật Blockchain'
            : !r.chainId
              ? 'Chưa có thông tin mạng'
              : liveText[result.live]}
        </b>
        <span>Chain ID</span>
        <b>{r.chainId ?? '—'}</b>
        <span>Địa chỉ hợp đồng</span>
        <code>{r.contract ?? 'Chưa có'}</code>
        <span>Hash nội dung</span>
        <code>0x{r.hash}</code>
      </div>
      {r.jobs.map((j) => (
        <div key={j.action} className="facts56">
          <span>
            {j.action === 'anchor' ? 'Giao dịch cấp' : 'Giao dịch thu hồi'}
          </span>
          <code>{j.tx_hash || 'Chưa có mã giao dịch'}</code>
          {j.confirmed_at && (
            <>
              <span>Đã xác nhận</span>
              <b>{new Date(j.confirmed_at).toLocaleString('vi-VN')}</b>
            </>
          )}
          {j.next_retry_at && j.status !== 'processing' && (
            <>
              <span>Lần xử lý tiếp</span>
              <b>{new Date(j.next_retry_at).toLocaleString('vi-VN')}</b>
            </>
          )}
        </div>
      ))}
      <p className={result.valid ? 'soft56' : 'notice56'}>
        {r.revoked
          ? 'Chứng chỉ đã mất hiệu lực trên LingoStep.'
          : result.valid
            ? 'Chữ ký hợp lệ và Blockchain đã xác nhận chứng chỉ.'
            : result.live === 'revoked'
              ? 'Blockchain đã ghi nhận thu hồi.'
              : 'Chưa thể xác nhận đầy đủ hiệu lực chứng chỉ.'}
      </p>
    </>
  );
}
export default function Certificates() {
  const [data, set] = useState<Data>(),
    [course, pickCourse] = useState(''),
    [status, pickStatus] = useState(''),
    [chain, pickChain] = useState(''),
    [search, type] = useState(''),
    [page, go] = useState(1),
    [version, reload] = useState(0),
    [loading, load] = useState(true),
    [error, fail] = useState(''),
    [mode, view] = useState<Mode>(),
    [row, select] = useState<Row>(),
    [eligible, options] = useState<Eligible[]>([]),
    [enrollment, pick] = useState(''),
    [code, enter] = useState(''),
    [result, show] = useState<Result>(),
    [reason, write] = useState(''),
    [busy, wait] = useState(false),
    [problem, warn] = useState(''),
    [find, query] = useState('');
  const ref = useRef<HTMLDialogElement>(null),
    pending = useRef<AbortController | null>(null);
  useEffect(() => {
    const ac = new AbortController();
    const q = new URLSearchParams({ page: String(page) });
    for (const [k, v] of Object.entries({
      course,
      status,
      chain,
      search: search.trim(),
    }))
      if (v) q.set(k, v);
    load(true);
    fail('');
    const timer = setTimeout(
      () =>
        api<Data>('?' + q, undefined, ac.signal)
          .then((d) => {
            if (ac.signal.aborted) return;
            if (page > 1 && d.total <= (page - 1) * 6) go(1);
            else set(d);
          })
          .catch((e) => {
            if (!ac.signal.aborted) fail(e.message);
          })
          .finally(() => {
            if (!ac.signal.aborted) load(false);
          }),
      search ? 250 : 0,
    );
    return () => {
      ac.abort();
      clearTimeout(timer);
    };
  }, [course, status, chain, search, page, version]);
  useEffect(() => {
    const d = ref.current!;
    if (mode) {
      d.showModal();
      d.scrollTop = 0;
    } else d.close();
  }, [mode]);
  useEffect(() => () => pending.current?.abort(), []);
  function reset(i = 0) {
    type('');
    pickCourse('');
    pickStatus(i === 3 ? 'revoked' : '');
    pickChain(i === 1 ? 'anchored' : i === 2 ? 'pending' : '');
    go(1);
    reload((v) => v + 1);
  }
  async function read<T>(path: string, done: (x: T) => void) {
    pending.current?.abort();
    const ac = new AbortController();
    pending.current = ac;
    wait(true);
    warn('');
    try {
      const x = await api<T>(path, undefined, ac.signal);
      if (!ac.signal.aborted) done(x);
    } catch (e) {
      if (!ac.signal.aborted) warn((e as Error).message);
    } finally {
      if (!ac.signal.aborted) {
        pending.current = null;
        wait(false);
      }
    }
  }
  function lookup(value: string) {
    show(undefined);
    if (!/^[a-zA-Z0-9_-]{32}$/.test(value.trim())) {
      warn(
        'Nhập đầy đủ mã chứng chỉ gồm 32 ký tự, phân biệt chữ hoa và chữ thường.',
      );
      return;
    }
    void read<Result>('?code=' + encodeURIComponent(value.trim()), (x) => {
      show(x);
      select(x.item);
      reload((v) => v + 1);
    });
  }
  function open(next?: Mode, r?: Row) {
    pending.current?.abort();
    pending.current = null;
    wait(false);
    view(next);
    select(r);
    write('');
    enter(r?.code ?? '');
    show(undefined);
    warn('');
    options([]);
    pick('');
    query('');
    if (next === 'issue') void read<Eligible[]>('?eligible', options);
    if (next === 'lookup' && r) lookup(r.code);
  }
  async function save() {
    if (busy) return;
    wait(true);
    warn('');
    try {
      if (mode === 'issue') {
        const issued = await api<Row>('', { action: 'issue', id: enrollment });
        reset();
        open('detail', issued);
      } else if (row) {
        const updated = await api<{
          revoked_at: string;
          revocation_reason: string;
        }>('', { action: 'revoke', id: row.id, reason: reason.trim() });
        reload((v) => v + 1);
        open('detail', {
          ...row,
          revoked: true,
          revokedAt: updated.revoked_at,
          reason: updated.revocation_reason,
          chain: row.chainId ? 'revoking' : 'unrecorded',
        });
      }
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const chosen = eligible.find((x) => x.id === enrollment);
  const matches = eligible.filter((x) =>
    [x.name, x.email, x.course]
      .join(' ')
      .toLowerCase()
      .includes(find.toLowerCase().trim()),
  );
  const titles = {
    issue: 'Cấp chứng chỉ',
    revoke: 'Thu hồi chứng chỉ',
    lookup: 'Tra cứu Blockchain',
    detail: 'Chi tiết chứng chỉ',
  };
  const locked = busy && (mode === 'revoke' || (mode === 'issue' && !!chosen));
  const label = (r: Row) => (
    <button className={'verify56 ' + r.chain} onClick={() => open('lookup', r)}>
      <Icon n={icons[r.chain]} />
      {chains[r.chain]}
    </button>
  );
  return (
    <main id="directory14" className="bank51 cert56">
      <div className="title">
        <div>
          <h1>Quản lý chứng chỉ</h1>
          <p>
            Cấp chứng chỉ hoàn thành khóa học và kiểm tra trạng thái trên
            Blockchain.
          </p>
        </div>
        <div className="line56">
          <button className="btn white" onClick={() => open('lookup')}>
            <Icon n="shield" />
            Tra cứu Blockchain
          </button>
          <button className="btn solid" onClick={() => open('issue')}>
            <Icon n="award" />
            Cấp chứng chỉ
          </button>
        </div>
      </div>
      <section className="stats">
        {['Tổng chứng chỉ', 'Đã xác thực', 'Chờ xác thực', 'Đã thu hồi'].map(
          (v, i) => (
            <button
              className="box"
              key={v}
              title={
                i === 1
                  ? 'Đã ghi nhận trên Blockchain theo lần đồng bộ gần nhất'
                  : v
              }
              onClick={() => reset(i)}
              style={
                {
                  '--bg': ['#dcf8ef', '#e6f1ff', '#fff0d9', '#ffe7ed'][i],
                  '--c': ['#008269', '#3168cd', '#c57204', '#c83953'][i],
                } as CSSProperties
              }
            >
              <div className="ico">
                <Icon n={(['award', 'shield', 'time', 'revoke'] as const)[i]} />
              </div>
              <div>
                <small>{v}</small>
                <b>{data?.stats[i] ?? '—'}</b>
              </div>
            </button>
          ),
        )}
      </section>
      <section className="box directory">
        <div className="tabs">
          <h2>
            Danh sách chứng chỉ <span>{data?.total ?? 0}</span>
          </h2>
          <button className="link" onClick={() => reset()}>
            <Icon n="reset" /> Đặt lại bộ lọc
          </button>
        </div>
        <div className="filters142">
          <label className="search">
            <Icon n="search" />
            <input
              placeholder="Tìm học viên, email hoặc mã chứng chỉ…"
              value={search}
              maxLength={180}
              onChange={(e) => {
                type(e.target.value);
                go(1);
              }}
            />
          </label>
          <div className="line56">
            <Dropdown
              label="Khóa học"
              placeholder="Tất cả khóa học"
              icon="book"
              options={data?.courses ?? {}}
              value={course}
              change={(x) => {
                pickCourse(x);
                go(1);
              }}
            />
            <Dropdown
              label="Trạng thái"
              placeholder="Mọi trạng thái"
              icon="filter"
              options={states}
              value={status}
              change={(x) => {
                pickStatus(x);
                go(1);
              }}
            />
            <Dropdown
              label="Blockchain"
              placeholder="Trạng thái Blockchain"
              icon="rise"
              options={chains}
              value={chain}
              change={(x) => {
                pickChain(x);
                go(1);
              }}
            />
          </div>
        </div>
        <div className="scroll56">
          <table>
            <thead>
              <tr>
                {[
                  'Học viên',
                  'Khóa học / Mã chứng chỉ',
                  'Ngày cấp',
                  'Trạng thái',
                  'Blockchain',
                  'Thao tác',
                ].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!loading &&
                !error &&
                data?.rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <button
                        className="person"
                        onClick={() => open('detail', r)}
                      >
                        <Person r={r} />
                      </button>
                    </td>
                    <td>
                      <b>{r.course}</b>
                      <small title={r.code}>
                        {r.code.slice(0, 9)}…{r.code.slice(-6)}
                      </small>
                      {!r.signature && (
                        <small className="bad56">Chưa xác minh chữ ký</small>
                      )}
                    </td>
                    <td>{date(r.date)}</td>
                    <td>
                      <Badge r={r} />
                    </td>
                    <td>{label(r)}</td>
                    <td>
                      <div className="actions56">
                        <Round
                          label="Xem chi tiết"
                          icon="eye"
                          on={() => open('detail', r)}
                        />
                        <Round
                          label="Tra cứu Blockchain"
                          icon="chain"
                          on={() => open('lookup', r)}
                        />
                        {!r.revoked && (
                          <Round
                            label="Thu hồi chứng chỉ"
                            icon="revoke"
                            on={() => open('revoke', r)}
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        <div className="pager">
          {error ? (
            <>
              <span role="alert">{error}</span>
              <button className="link" onClick={() => reload((v) => v + 1)}>
                Thử lại
              </button>
            </>
          ) : loading ? (
            'Đang tải…'
          ) : data?.total ? (
            <>
              {(page - 1) * 6 + 1}–{Math.min(page * 6, data.total)} /{' '}
              {data.total} chứng chỉ
              <div className="line56">
                <Round
                  label="Trang trước"
                  icon="prev"
                  disabled={page === 1}
                  on={() => go(page - 1)}
                />
                {page} / {Math.ceil(data.total / 6)}
                <Round
                  label="Trang sau"
                  icon="next"
                  disabled={page * 6 >= data.total}
                  on={() => go(page + 1)}
                />
              </div>
            </>
          ) : (
            'Chưa có chứng chỉ phù hợp.'
          )}
        </div>
      </section>
      <p className="caption56">
        Trạng thái Blockchain theo lần đồng bộ gần nhất. Chọn tra cứu để kiểm
        tra trực tiếp.
      </p>
      <dialog
        id="certDialog"
        ref={ref}
        onCancel={(e) => {
          e.preventDefault();
          if (!locked) open();
        }}
      >
        <div className="line56 apart56">
          <h2>{mode && titles[mode]}</h2>
          <Round
            label="Đóng"
            icon="close"
            on={() => open()}
            disabled={locked}
          />
        </div>
        {mode === 'detail' && row && (
          <>
            {row.signature ? (
              <div className="sheet56">
                <Seal />
                <b>LINGOSTEP</b>
                <h3>Chứng chỉ hoàn thành khóa học</h3>
                <p>Chứng nhận học viên</p>
                <strong>{row.name}</strong>
                <p>đã hoàn thành khóa học</p>
                <b>{row.course}</b>
                <p>
                  {row.code} · {date(row.date)}
                </p>
                {row.revoked && <span className="stamp56">ĐÃ THU HỒI</span>}
              </div>
            ) : (
              <div className="notice56">
                Không thể xác minh chữ ký. Dữ liệu ghi danh hiện tại: {row.name}{' '}
                · {row.course} · {row.code}
              </div>
            )}
            <div className="line56 apart56">
              <Badge r={row} />
              {label(row)}
            </div>
            {row.revoked && (
              <div className="notice56">
                Thu hồi ngày {date(row.revokedAt)}{' '}
                {row.revoker && 'bởi ' + row.revoker}
                <br />
                {row.reason}
              </div>
            )}
            {notice}
            <div className="foot56">
              {!row.revoked && (
                <button
                  className="btn red56"
                  onClick={() => open('revoke', row)}
                >
                  <Icon n="revoke" /> Thu hồi chứng chỉ
                </button>
              )}
              <button className="btn solid" onClick={() => open('lookup', row)}>
                <Icon n="shield" />
                Tra cứu Blockchain
              </button>
            </div>
          </>
        )}
        {mode === 'issue' && !busy && !problem && !eligible.length && (
          <p>Chưa có học viên đủ điều kiện và chưa được cấp chứng chỉ.</p>
        )}
        {mode === 'issue' && !!eligible.length && (
          <>
            <p>
              Chọn học viên đã hoàn thành khóa học và chưa được cấp chứng chỉ.
            </p>
            <fieldset disabled={busy}>
              <input
                aria-label="Tìm học viên"
                placeholder="Tìm theo tên, email hoặc khóa học…"
                value={find}
                onChange={(e) => {
                  query(e.target.value);
                  pick('');
                }}
              />
              {matches.length ? (
                <Dropdown
                  icon="cap"
                  label="Học viên"
                  placeholder="Chọn học viên và khóa học"
                  value={enrollment}
                  options={Object.fromEntries(
                    matches.map((e) => [
                      e.id,
                      e.name + ' · ' + e.email + ' · ' + e.course,
                    ]),
                  )}
                  change={pick}
                />
              ) : (
                <p>Không tìm thấy học viên.</p>
              )}
              {chosen && (
                <div className="soft56">
                  <div className="line56 apart56">
                    <b>{chosen.name}</b>
                    <span className="pill56">✓ Đủ điều kiện</span>
                  </div>
                  <p>{chosen.course}</p>
                  <div className="bar56" />
                  Hoàn thành 100% bài học yêu cầu{' '}
                  {chosen.final && '· Đạt điểm thi cuối khóa'}
                </div>
              )}
              {notice}
              <div className="foot56">
                <button className="btn white" onClick={() => open()}>
                  Hủy
                </button>
                <button
                  className="btn solid"
                  onClick={save}
                  disabled={!chosen || busy}
                >
                  <Icon n="award" />
                  Xác nhận cấp
                </button>
              </div>
            </fieldset>
          </>
        )}
        {mode === 'revoke' && row && (
          <>
            <div className="person soft56">
              <Person r={row} />
            </div>
            <b>{row.course}</b>
            <p>{row.code}</p>
            <p className="notice56">
              Sau khi xác nhận, chứng chỉ sẽ mất hiệu lực trên LingoStep ngay cả
              khi Blockchain chưa ghi nhận việc thu hồi.
            </p>
            <label>
              Lý do thu hồi
              <textarea
                maxLength={500}
                rows={4}
                placeholder="Nhập lý do thu hồi (10–500 ký tự)…"
                value={reason}
                onChange={(e) => write(e.target.value)}
              />
            </label>
            <div className="foot56">
              <button
                className="btn white"
                disabled={busy}
                onClick={() => open()}
              >
                Hủy
              </button>
              <button
                className="btn red56 solid"
                disabled={busy || reason.trim().length < 10}
                onClick={save}
              >
                <Icon n="revoke" />
                Xác nhận thu hồi
              </button>
            </div>
          </>
        )}
        {mode === 'lookup' && (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                lookup(code);
              }}
            >
              <label htmlFor="code56">Mã chứng chỉ</label>
              <div className="entry56">
                <input
                  id="code56"
                  required
                  placeholder="Nhập đầy đủ mã chứng chỉ"
                  disabled={busy}
                  value={code}
                  onChange={(e) => {
                    enter(e.target.value);
                    show(undefined);
                    warn('');
                  }}
                />
                <button className="btn solid" disabled={busy}>
                  <Icon n="search" />
                  Tra cứu
                </button>
              </div>
            </form>
            {result && (
              <>
                <Verification result={result} />
                <div className="foot56">
                  <button
                    className="btn white"
                    onClick={() => open('detail', result.item)}
                  >
                    <Icon n="eye" />
                    Xem chứng chỉ
                  </button>
                  <button className="btn solid" onClick={() => lookup(code)}>
                    <Icon n="reset" />
                    Kiểm tra lại
                  </button>
                </div>
              </>
            )}
          </>
        )}
        {busy && <p role="status">Đang xử lý…</p>}
        {problem && <p role="alert">{problem}</p>}
      </dialog>
    </main>
  );
}
