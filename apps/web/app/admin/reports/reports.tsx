'use client';
import { useEffect, useState, useRef, type CSSProperties } from 'react';
import { Icon } from '../icons';
import { Dropdown } from '../question-bank/dropdown';
import '../users/accounts.css';
import '../question-bank/bank.css';
import '../notifications/campaigns.css';
import './reports.css';
const path = '/api/auth/admin-reports';
const states: Record<string, string> = {
  pending: 'Chờ xử lý',
  reviewing: 'Đang xem xét',
  resolved: 'Đã xử lý',
  dismissed: 'Đã bác bỏ',
};
const reasons: Record<string, string> = {
  spam: 'Spam, quảng cáo',
  harassment: 'Quấy rối',
  fraud: 'Lừa đảo',
  inappropriate: 'Nội dung không phù hợp',
  other: 'Khác',
};
const sources: Record<string, string> = {
  chat: 'Tin nhắn riêng',
  profile: 'Tài khoản',
};
const decisions: Record<string, string> = {
  warn: 'Cảnh cáo',
  day: 'Khóa 24 giờ',
  week: 'Khóa 7 ngày',
  ban: 'Khóa vĩnh viễn',
  dismiss: 'Bác bỏ',
};
type Person = { display_name: string };
type Row = {
  id: string;
  status: string;
  source: string;
  reason: string;
  details: string;
  evidence: string | null;
  created_at: string;
  reviewed_at: string | null;
  decision: string | null;
  decision_note: string | null;
  subject: Person & { status: string };
  reporter: Person;
  reviewer: Person | null;
};
const time = (s: string) =>
  new Date(s).toLocaleString('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
const code = (r: Row) => '#BC' + r.id.slice(0, 8).toUpperCase();
const titles = {
  detail: 'Chi tiết báo cáo',
  choose: 'Xử lý tài khoản',
  confirm: 'Xác nhận quyết định',
  history: 'Nhật ký xử lý',
  stats: 'Thống kê báo cáo',
};
type Mode = keyof typeof titles;
export default function Reports() {
  const [rows, set] = useState<Row[]>(),
    [q, search] = useState(''),
    [status, filter] = useState(''),
    [source, pick] = useState(''),
    [reason, select] = useState(''),
    [mode, show] = useState<Mode>(),
    [r, target] = useState<Row>(),
    [action, choose] = useState('warn'),
    [note, write] = useState(''),
    [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [pg, page] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  async function load() {
    const res = await fetch(path, { cache: 'no-store' });
    if (!res.ok) throw Error();
    const next: Row[] = await res.json();
    set(next);
    return next;
  }
  useEffect(() => {
    void load().catch(() =>
      fail('Không tải được báo cáo. Vui lòng tải lại trang.'),
    );
  }, []);
  useEffect(() => {
    const d = dialog.current!;
    if (mode) {
      d.showModal();
      d.scrollTop = 0;
    } else d.close();
  }, [mode, r]);
  const all = rows ?? [],
    count = (s: string) => all.filter((x) => !s || x.status === s).length;
  const list = all.filter(
    (x) =>
      (!status || status === x.status) &&
      (!source || x.source === source) &&
      (!reason || x.reason === reason) &&
      [
        code(x),
        x.id,
        x.subject.display_name,
        x.reporter.display_name,
        x.details,
        x.evidence,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  function reset(s = '') {
    filter(s);
    search('');
    pick('');
    select('');
    page(0);
  }
  function open(x: Row, m: Mode = 'detail') {
    target(x);
    choose('warn');
    write('');
    fail('');
    show(m);
  }
  async function save(a: string) {
    wait(true);
    fail('');
    try {
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: r?.id, action: a, note }),
      });
      if (!res.ok) {
        fail(
          res.status === 403
            ? 'Không thể xử lý tài khoản này hoặc báo cáo liên quan đến bạn.'
            : 'Không thể lưu. Kiểm tra trạng thái báo cáo và tài khoản.',
        );
        await load();
        return;
      }
      const next = await load();
      const updated = next.find((x) => x.id === r?.id);
      reset();
      if (updated) open(updated);
      else show(undefined);
    } catch {
      fail('Chưa xác nhận được kết quả. Tải lại trang để kiểm tra.');
    } finally {
      wait(false);
    }
  }
  const tag = (s: string) => <span className={'tag58 ' + s}>{states[s]}</span>;
  const pair = (k: string, v: string | number) => (
    <div key={k} className="key57">
      <span>{k}</span>
      <b>{v}</b>
    </div>
  );
  const history = all
    .filter((x) => x.reviewed_at)
    .sort((a, b) => Date.parse(b.reviewed_at!) - Date.parse(a.reviewed_at!));
  return (
    <main id="directory14" className="bank51 campaign57 reports58">
      <div className="title">
        <div>
          <h1>Quản lý báo cáo vi phạm</h1>
          <p>Xem xét nội dung bị báo cáo và xử lý tài khoản vi phạm.</p>
        </div>
        <div className="line57">
          <button className="btn white" onClick={() => show('stats')}>
            <Icon n="chart" />
            Thống kê
          </button>
          <button className="btn solid" onClick={() => show('history')}>
            <Icon n="test" />
            Nhật ký xử lý
          </button>
        </div>
      </div>
      <section className="stats">
        {['', 'pending', 'reviewing', 'resolved'].map((s, i) => (
          <button
            key={s}
            className="box"
            onClick={() => reset(s)}
            style={
              {
                '--bg': ['#edf1f1', '#fff1dc', '#e6efff', '#dcf8ef'][i],
                '--c': ['#506367', '#995000', '#305cb0', '#00705b'][i],
              } as CSSProperties
            }
          >
            <div className="ico">
              <Icon n={(['flag', 'bell', 'eye', 'test'] as const)[i]} />
            </div>
            <div>
              <small>{states[s] || 'Tổng báo cáo'}</small>
              <b>{rows ? count(s) : '—'}</b>
            </div>
          </button>
        ))}
      </section>
      {error && !mode && <p role="alert">{error}</p>}
      <section className="box directory">
        <div className="tabs">
          <h2>
            Danh sách báo cáo <span>{list.length}</span>
          </h2>
          <button className="link" onClick={() => reset()}>
            <Icon n="reset" />
            Đặt lại bộ lọc
          </button>
        </div>
        <div className="filters142">
          <label className="search">
            <Icon n="search" />
            <input
              placeholder="Tìm mã báo cáo, tên học viên, nội dung…"
              value={q}
              onChange={(e) => {
                page(0);
                search(e.target.value);
              }}
            />
          </label>
          <div className="line57">
            {['Lý do', 'Nguồn', 'Trạng thái'].map((k, i) => (
              <Dropdown
                key={k}
                label={k}
                placeholder={k}
                icon={i === 1 ? 'book' : 'filter'}
                options={[reasons, sources, states][i]}
                value={[reason, source, status][i]}
                change={(v) => {
                  page(0);
                  [select, pick, filter][i](v);
                }}
              />
            ))}
          </div>
        </div>
        <div className="scroll57">
          <table>
            <thead>
              <tr>
                {[
                  'Tài khoản bị báo cáo',
                  'Lý do',
                  'Nguồn',
                  'Thời gian',
                  'Trạng thái',
                  'Thao tác',
                ].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.slice(pg * 10, pg * 10 + 10).map((x) => (
                <tr key={x.id}>
                  <td>
                    <button className="person" onClick={() => open(x)}>
                      <span className="face">
                        {x.subject.display_name
                          .split(' ')
                          .slice(-2)
                          .map((v) => v[0])
                          .join('')}
                      </span>
                      <span>
                        {x.subject.display_name}
                        <small>{code(x)}</small>
                      </span>
                    </button>
                  </td>
                  <td>{reasons[x.reason]}</td>
                  <td>{sources[x.source]}</td>
                  <td>{time(x.created_at)}</td>
                  <td>{tag(x.status)}</td>
                  <td>
                    <div className="actions57">
                      <button
                        className="round"
                        title="Xem chi tiết"
                        onClick={() => open(x)}
                      >
                        <Icon n="eye" />
                      </button>
                      {!x.reviewed_at && (
                        <button
                          className="round"
                          title="Xử lý"
                          onClick={() => open(x, 'choose')}
                        >
                          <Icon n="edit" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pager">
          {!rows
            ? 'Đang tải…'
            : list.length
              ? 'Trang ' + (pg + 1) + ' / ' + Math.ceil(list.length / 10)
              : 'Không có báo cáo phù hợp'}
          <div>
            <button disabled={!pg} onClick={() => page(pg - 1)}>
              ‹
            </button>
            <button
              disabled={(pg + 1) * 10 >= list.length}
              onClick={() => page(pg + 1)}
            >
              ›
            </button>
          </div>
        </div>
      </section>
      <dialog
        id="dialog57"
        ref={dialog}
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) show(undefined);
        }}
      >
        <div className="line57 apart57">
          <h2>
            {mode === 'choose' && action === 'dismiss'
              ? 'Bác bỏ báo cáo'
              : mode && titles[mode]}{' '}
            {mode === 'detail' && r && code(r)}
          </h2>
          <button
            className="round"
            aria-label="Đóng"
            disabled={busy}
            onClick={() => show(undefined)}
          >
            <Icon n="close" />
          </button>
        </div>
        {mode === 'stats' && (
          <>
            {Object.entries(states).map(([s, k]) => pair(k, count(s)))}
            <h3>Theo lý do</h3>
            {Object.entries(reasons).map(([s, k]) =>
              pair(k, all.filter((x) => x.reason === s).length),
            )}
          </>
        )}
        {mode === 'history' &&
          (history.length ? (
            history.map((x) => (
              <div key={x.id} className="e58">
                <small>
                  {code(x)} · {x.reviewer?.display_name} ·{' '}
                  {time(x.reviewed_at!)}
                </small>
                <b>
                  {x.subject.display_name} ·{' '}
                  {decisions[x.decision ?? ''] || states[x.status]}
                </b>
                <p>{x.decision_note}</p>
                <button className="link" onClick={() => open(x)}>
                  Xem báo cáo
                </button>
              </div>
            ))
          ) : (
            <p>Chưa có quyết định xử lý.</p>
          ))}
        {r && mode !== 'history' && mode !== 'stats' && (
          <>
            {mode === 'detail' && tag(r.status)}
            <div className="e58">
              <small>
                {sources[r.source]} · {time(r.created_at)}
              </small>
              <b>
                {r.subject.display_name}{' '}
                {r.subject.status === 'locked' && '· Đã khóa'}
              </b>
              <p>{r.evidence || 'Không có nội dung đính kèm.'}</p>
            </div>
            {mode === 'detail' && (
              <>
                {pair('Người báo cáo', r.reporter.display_name)}
                {pair('Lý do', reasons[r.reason])}
                <p>{r.details}</p>
                {r.reviewer && pair('Quản trị viên', r.reviewer.display_name)}
                {r.reviewed_at ? (
                  <>
                    {pair(
                      'Quyết định',
                      decisions[r.decision ?? ''] || states[r.status],
                    )}
                    <p>{r.decision_note}</p>
                  </>
                ) : (
                  <div className="foot57">
                    {r.status === 'pending' && (
                      <button
                        className="btn white"
                        disabled={busy}
                        onClick={() => save('claim')}
                      >
                        Nhận xử lý
                      </button>
                    )}
                    <button
                      className="btn white"
                      disabled={busy}
                      onClick={() => {
                        choose('dismiss');
                        show('choose');
                      }}
                    >
                      Bác bỏ
                    </button>
                    <button
                      className="btn solid"
                      disabled={busy}
                      onClick={() => open(r, 'choose')}
                    >
                      Xử lý tài khoản
                    </button>
                  </div>
                )}
              </>
            )}
            {mode === 'choose' && (
              <>
                {action !== 'dismiss' &&
                  Object.keys(decisions)
                    .slice(0, 4)
                    .map((k) => (
                      <label className="option58" key={k}>
                        <input
                          type="radio"
                          name="decision"
                          checked={action === k}
                          onChange={() => choose(k)}
                        />
                        {decisions[k]}
                      </label>
                    ))}
                <textarea
                  placeholder={
                    action === 'warn'
                      ? 'Nội dung cảnh cáo gửi cho học viên…'
                      : 'Nhập lý do quyết định…'
                  }
                  maxLength={400}
                  value={note}
                  onChange={(e) => write(e.target.value)}
                />
                <div className="foot57">
                  <button className="btn white" onClick={() => open(r)}>
                    Quay lại
                  </button>
                  <button
                    className="btn solid"
                    disabled={!note.trim()}
                    onClick={() => show('confirm')}
                  >
                    Tiếp tục
                  </button>
                </div>
              </>
            )}
            {mode === 'confirm' && (
              <>
                {pair('Quyết định', decisions[action])}
                <p>{note}</p>
                {['day', 'week', 'ban'].includes(action) && (
                  <p>Tất cả phiên đăng nhập của học viên sẽ bị thu hồi.</p>
                )}
                <div className="foot57">
                  <button
                    className="btn white"
                    disabled={busy}
                    onClick={() => show('choose')}
                  >
                    Quay lại
                  </button>
                  <button
                    className="btn solid"
                    disabled={busy}
                    onClick={() => save(action)}
                  >
                    Xác nhận
                  </button>
                </div>
              </>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </dialog>
    </main>
  );
}
