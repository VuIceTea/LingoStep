'use client';
import { useEffect, useRef, useState } from 'react';
import { Header } from '../home/header';
import { Footer } from '../home/footer';
import { Panel } from '../home/panel';
import { policies } from '../home/policies';
import { StudentDialog } from '../student/dialog';
import type { Account } from '../student/client';
import '../student/student.css';
import '../courses/courses.css';

import { loadAccount, request } from '../student/client';
import { Mark, down } from '../courses/catalog';
import {
  type Certificate,
  issued,
  state,
  tabs,
  theme,
  imageUrl,
} from './certificate';
import '../my-courses/my.css';
import './certificates.css';
const sorts = ['Mới nhất', 'Cũ nhất', 'Tên A → Z', 'Tên Z → A'];
const shield = 'M12 2l9 4v5q0 7-9 11Q3 18 3 11V6zM8 12l3 3 5-6';
const download = <Mark d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5" />;
function colors(c: Certificate) {
  const [ink, bg] = theme(c);
  return { '--ink': ink, '--bg': bg } as React.CSSProperties;
}
function Labels({ c }: { c: Certificate }) {
  const status = state(c);
  return (
    <div className="certline">
      <b>
        <Mark
          d={
            c.exam_type.code === 'TOEIC'
              ? 'M3 8h18v12H3zM8 8V4h8v4M3 12q9 5 18 0'
              : c.exam_type.code === 'IELTS'
                ? 'M2 9l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6M22 9v9'
                : 'M12 7Q7 4 2 5v14q5-1 10 2 5-3 10-2V5Q17 4 12 7v14'
          }
        />
        {c.exam_type.name}
      </b>
      <span className={status === 2 ? 'waiting' : status >= 3 ? 'revoked' : ''}>
        <Mark
          d={
            status === 1
              ? shield
              : status === 2
                ? 'M12 3a9 9 0 1 0 .01 0M12 7v5l3 2'
                : 'M12 3a9 9 0 1 0 .01 0M6 6l12 12'
          }
        />
        {tabs[status]}
      </span>
    </div>
  );
}
function save(c: Certificate) {
  const a = document.createElement('a');
  a.download = 'LingoStep-' + c.public_code + '.svg';
  a.href = imageUrl(c);
  a.click();
}
function Paper({ c }: { c: Certificate }) {
  return (
    <img
      width="900"
      height="600"
      src={imageUrl(c)}
      alt={
        'Chứng chỉ ' + (c.course_title || '') + ' · ' + (c.recipient_name || '')
      }
    />
  );
}
type Verification = {
  valid: boolean;
  signature_valid: boolean;
  revoked?: boolean;
  chain_status: string;
  status: string;
};
function Details({
  c,
  close,
  update,
}: {
  c: Certificate;
  close: () => void;
  update: (status: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  async function verify() {
    setBusy(true);
    setMessage('');
    try {
      const result = await request<Verification>(
        'credentials/verify/' + encodeURIComponent(c.public_code),
      );
      const revoked =
        result.revoked ||
        result.status === 'revoked' ||
        result.chain_status === 'revoked';
      if (revoked) update('revoked');
      else if (result.valid) update('anchored');
      else if (!result.signature_valid) update('unverifiable');
      else if (result.status === 'pending_anchor') update('pending_anchor');
      else if (result.chain_status !== 'unavailable') update('unverifiable');
      setMessage(
        revoked
          ? 'Chứng chỉ đã bị thu hồi.'
          : result.valid
            ? 'Chữ ký hợp lệ. Bản ghi trên blockchain đã được xác nhận.'
            : !result.signature_valid
              ? 'Không thể xác thực chữ ký.'
              : result.chain_status === 'unavailable'
                ? 'Chưa kết nối được blockchain. Vui lòng thử lại sau.'
                : result.status === 'pending_anchor'
                  ? 'Đang chờ xác nhận trên blockchain.'
                  : 'Không xác nhận được bản ghi trên blockchain.',
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Không thể xác thực.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      id="viewer"
      style={colors(c)}
      ref={dialog}
      onClose={close}
      aria-label="Chi tiết chứng chỉ"
    >
      <div className="heading17">
        <h2>Chi tiết chứng chỉ</h2>
        <button
          className="close18"
          aria-label="Đóng"
          onClick={() => dialog.current?.close()}
        >
          ×
        </button>
      </div>
      <div className="paper18">
        <Paper c={c} />
      </div>
      <Labels c={c} />
      <p style={{ marginTop: 12, overflowWrap: 'anywhere' }}>{c.public_code}</p>
      <div className="actions18">
        <button onClick={verify} disabled={busy}>
          <Mark d={shield} />
          {busy ? 'Đang kiểm tra…' : 'Xác thực'}
        </button>
        <button onClick={() => save(c)} disabled={state(c) >= 3 || busy}>
          {download} Tải xuống
        </button>
      </div>
      <output>{message}</output>
    </dialog>
  );
}
export default function Certificates() {
  const [cards, setCards] = useState<Certificate[]>([]),
    [error, warn] = useState(''),
    [loading, wait] = useState(true),
    [selected, select] = useState('');
  const current = cards.find((c) => c.id === selected);
  const [user, setUser] = useState<Account | null>(null),
    [panel, setPanel] = useState(''),
    [search, query] = useState(''),
    [type, choose] = useState(0),
    [order, sort] = useState(0),
    elapsed = useRef(0);
  const details = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    let live = true;
    async function load() {
      const account = await loadAccount();
      if (!live) return;
      if (!account) {
        location.replace('/login');
        return;
      }
      setUser(account);
      if (!account.roles.includes('student'))
        throw Error('Trang này dành cho học viên.');
      const data = await request<Certificate[]>('credentials/mine');
      if (live) setCards(data);
    }
    load()
      .catch((e) => {
        if (live) warn(e.message);
      })
      .finally(() => {
        if (live) wait(false);
      });
    function close(e: Event) {
      if (details.current && !details.current.contains(e.target as Node))
        details.current.open = false;
    }
    document.addEventListener('click', close);
    return () => {
      live = false;
      document.removeEventListener('click', close);
    };
  }, []);
  const student = !!user?.roles.includes('student');
  function open(n: string) {
    if (['login', 'register', 'settings'].includes(n)) location.assign('/' + n);
    else setPanel(n);
  }

  const filtered = cards.filter(
    (c) =>
      (!type || state(c) === type) &&
      [c.course_title, c.exam_type.name, c.public_code]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  filtered.sort((a, b) =>
    order < 2
      ? (Date.parse(b.issued_at) - Date.parse(a.issued_at)) *
        (order === 0 ? 1 : -1)
      : (a.course_title || '').localeCompare(b.course_title || '', 'vi') *
        (order === 2 ? 1 : -1),
  );
  return (
    <div id={student ? 'student' : undefined}>
      <Header open={open} user={user} catalog />
      <main className="wrap mine17 cert18" id="catalog">
        <a href="/">Trang chủ</a>　›　Chứng chỉ của tôi
        <div className="hero6">
          <h1>
            Chứng chỉ <em>của tôi</em>
          </h1>
          Xem, tải xuống và xác thực chứng chỉ hoàn thành khóa học.
          <form
            className="find6"
            onSubmit={(e) => {
              e.preventDefault();
            }}
          >
            <Mark d="M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6" />
            <input
              type="search"
              placeholder="Tìm khóa học hoặc mã chứng chỉ..."
              aria-label="Tên khóa học hoặc mã chứng chỉ"
              value={search}
              onChange={(e) => {
                query(e.target.value);
              }}
            />
            <button className="green6">Tìm kiếm</button>
          </form>
        </div>
        <div className="bar6">
          <div className="tabs6" id="types6">
            {tabs
              .slice(0, cards.some((c) => state(c) === 4) || type === 4 ? 5 : 4)
              .map((label, v) => (
                <button
                  key={v}
                  className={type === v ? 'on6' : ''}
                  aria-pressed={type === v}
                  onClick={() => {
                    choose(v);
                  }}
                >
                  {label}
                  <span>
                    {v
                      ? cards.filter((c) => state(c) === v).length
                      : cards.length}
                  </span>
                </button>
              ))}
          </div>
          <div className="tabs6">
            <details
              ref={details}
              onKeyDown={(e) => {
                if (e.key === 'Escape') e.currentTarget.open = false;
              }}
            >
              <summary>
                <Mark d="M3 6h11M3 12h8M3 18h5M18 5v14m-4-4 4 4 4-4" />
                {sorts[order]}
                {down}
              </summary>
              <div>
                {sorts.map((s, i) => (
                  <button
                    key={s}
                    onClick={() => {
                      sort(i);

                      details.current!.open = false;
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </details>
          </div>
        </div>
        <div className="heading17">
          <h2 aria-live="polite">
            {loading
              ? 'Đang tải chứng chỉ…'
              : error || filtered.length + ' chứng chỉ'}
          </h2>
          <a href="/my-courses">Khóa học của tôi →</a>
        </div>
        {error && (
          <button className="green6" onClick={() => location.reload()}>
            Thử lại
          </button>
        )}
        <div id="certs">
          {!loading && !error && !filtered.length && (
            <div className="empty17">
              {cards.length
                ? 'Không có chứng chỉ phù hợp.'
                : 'Bạn chưa có chứng chỉ nào.'}
            </div>
          )}
          {filtered.map((c) => (
            <article key={c.id} style={colors(c)}>
              <button className="paper18" onClick={() => select(c.id)}>
                <Paper c={c} />
              </button>
              <div className="certbody">
                <Labels c={c} />
                <h3>{c.course_title || 'Không đọc được nội dung chứng chỉ'}</h3>
                <p>
                  <Mark d="M3 5h18v16H3zM7 3v4m10-4v4M3 10h18" />
                  Ngày cấp · {issued(c)}
                </p>
                <p>
                  <Mark d="M9 3L6 21M18 3l-3 18M4 9h17M3 15h17" />
                  {c.public_code}
                </p>
                <div className="actions18">
                  <button onClick={() => select(c.id)}>Xem chi tiết →</button>
                  <button
                    aria-label="Tải xuống"
                    title="Tải xuống SVG"
                    disabled={state(c) >= 3}
                    onClick={() => save(c)}
                  >
                    {download}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
        <div className="info18">
          ⓘ　Chứng chỉ do LingoStep cấp để ghi nhận việc hoàn thành khóa học,
          không thay thế chứng chỉ IELTS hoặc TOEIC chính thức.
        </div>
        {current && (
          <Details
            c={current}
            close={() => select('')}
            update={(status) =>
              setCards((prev) =>
                prev.map((c) => (c.id === current.id ? { ...c, status } : c)),
              )
            }
          />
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
