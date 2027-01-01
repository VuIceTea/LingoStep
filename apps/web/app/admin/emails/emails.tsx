'use client';
import { useState, useRef, useEffect, type CSSProperties } from 'react';
import {
  LuMail,
  LuFileText,
  LuClock,
  LuCheck,
  LuHistory,
  LuPlus,
  LuPencil,
  LuX,
  LuSave,
} from 'react-icons/lu';
import '../../support/support.css';
import './emails.css';
const blank = {
  name: '',
  category: 'Hệ thống',
  subject: '',
  body: '',
  label: 'Xem chi tiết',
};
type Template = typeof blank & { id?: number; revision?: number };
type Log = {
  id: number;
  subject: string;
  to: string;
  name: string;
  body: string;
  state: string;
  created: string;
  retry: { id: number; revision: number } | null;
};
const states = ['Mẫu email', 'Đã gửi', 'Đang chờ', 'Gửi lỗi'],
  keys = ['', 'sent', 'sending', 'failed'],
  colors = ['#754adc', '#008468', '#cb7100', '#cf3954'];
const fill = (s: string) =>
  s
    .replaceAll('{tên}', 'Mai')
    .replaceAll('{khóa học}', 'TOEIC 650+ Listening & Reading')
    .replaceAll('{học phí}', '150.000 ₫');
const url = '/api/auth/emails';
export default function Emails() {
  const [data, set] = useState<{ templates: Template[]; logs: Log[] }>({
      templates: [],
      logs: [],
    }),
    [q, search] = useState(''),
    [tab, choose] = useState(0),
    [id, pick] = useState<number>(),
    [draft, edit] = useState<Template>(blank),
    [error, warn] = useState(''),
    [busy, lock] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    seq = useRef(0);
  async function load() {
    const n = ++seq.current;
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw Error();
      const next = await res.json();
      if (n === seq.current) set(next);
    } catch {
      if (n === seq.current)
        warn('Không tải được dữ liệu email. Vui lòng tải lại trang.');
    }
  }
  useEffect(() => {
    void load();
    const find = (e: Event) => search((e as CustomEvent<string>).detail);
    window.addEventListener('admin-search', find);
    window.addEventListener('focus', load);
    return () => {
      window.removeEventListener('admin-search', find);
      window.removeEventListener('focus', load);
    };
  }, []);
  function open(t: Template) {
    warn('');
    edit(t);
    dialog.current?.showModal();
  }
  async function submit(log?: Log) {
    lock(true);
    warn('');
    try {
      const res = await fetch(log ? '/api/auth/contacts' : url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          log ? { ...log.retry, action: 'reply', body: log.body } : draft,
        ),
      });
      if (!res.ok) {
        warn(
          res.status === 409
            ? 'Dữ liệu đã thay đổi. Hãy mở lại mẫu hoặc thư mới nhất.'
            : log
              ? 'Gửi lại không thành công.'
              : 'Không lưu được mẫu. Kiểm tra các trường và thử lại.',
        );
        return;
      }
      const saved = await res.json();
      if (!log) {
        dialog.current?.close();
        choose(0);
        pick(saved.id);
        const field = document.querySelector<HTMLInputElement>(
          '#admin14 header input',
        );
        if (field) field.value = '';
        search('');
      } else {
        choose(4);
        pick(undefined);
        warn(
          saved.transport === 'smtp'
            ? 'Máy chủ đã nhận thư.'
            : 'Đã tạo bản xem trước, chưa gửi email.',
        );
      }
    } catch {
      warn('Mất kết nối. Kiểm tra dữ liệu trước khi thử lại.');
    } finally {
      await load();
      lock(false);
    }
  }
  const rows: (Log | Template)[] = tab
    ? data.logs.filter((l) => tab === 4 || l.state === keys[tab])
    : data.templates;
  const list = rows.filter((x) =>
    [x.name, x.subject, x.body, 'to' in x ? x.to : x.category]
      .join(' ')
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  );
  const r = list.find((x) => x.id === id) || list[0];
  function switchTo(i: number) {
    choose(i);
    pick(undefined);
    warn('');
    void load();
  }
  return (
    <main id="emails48">
      <div className="split40">
        <div>
          <h1>Email hệ thống</h1>
          <p>Quản lý mẫu thư và theo dõi trạng thái gửi email.</p>
        </div>
        <div className="actions40">
          <button className="bt40" onClick={() => switchTo(4)}>
            <LuHistory /> Lịch sử gửi
          </button>
          <button className="primary40" onClick={() => open(blank)}>
            <LuPlus /> Tạo mẫu
          </button>
        </div>
      </div>
      <div className="stats42">
        {states.map((s, i) => {
          const Icon = [LuFileText, LuCheck, LuClock, LuMail][i];
          return (
            <button
              key={s}
              style={{ '--c': colors[i] } as CSSProperties}
              className={tab === i ? 'active' : ''}
              onClick={() => switchTo(i)}
            >
              <span>
                <i>
                  <Icon />
                </i>
                {s}
              </span>
              <b>
                {i
                  ? data.logs.filter((l) => l.state === keys[i]).length
                  : data.templates.length}
              </b>
              <small>
                {
                  [
                    'Trong thư viện',
                    'Máy chủ đã nhận',
                    'Đang gửi',
                    'Cần kiểm tra',
                  ][i]
                }
              </small>
            </button>
          );
        })}
      </div>
      {error && <p role="status">{error}</p>}
      <div className="desk43">
        <section className="box40">
          <div className="split40">
            <h2>
              {tab ? 'Lịch sử gửi' : 'Thư viện mẫu'}{' '}
              <span className="count40">{list.length}</span>
            </h2>
            {!!tab && (
              <button className="mint40" onClick={() => switchTo(4)}>
                Tất cả
              </button>
            )}
          </div>
          {!!tab && <p>Phản hồi từ Liên hệ & góp ý</p>}
          {list.map((x) => (
            <button
              key={x.id}
              className={'ticket43 ' + (x === r ? 'sel' : '')}
              onClick={() => pick(x.id)}
            >
              <span className="split40">
                <b>{'to' in x ? x.to : x.name}</b>
                <LuMail />
              </span>
              <small>
                {'to' in x
                  ? new Date(x.created).toLocaleString('vi-VN')
                  : x.category}
              </small>
              {'to' in x && (
                <strong style={{ color: colors[keys.indexOf(x.state)] }}>
                  {states[keys.indexOf(x.state)]}
                </strong>
              )}
            </button>
          ))}
        </section>
        <section className="box40">
          {!r ? (
            'Không có kết quả phù hợp.'
          ) : 'to' in r ? (
            <>
              <h2>{r.subject}</h2>
              <p>Đến {r.to}</p>
              <article>
                Chào {r.name},<p>{r.body}</p>Trân trọng,
                <br />
                Đội ngũ LingoStep
              </article>
              {r.retry && (
                <button
                  disabled={busy}
                  className="mint40"
                  onClick={() => {
                    if (confirm('Gửi lại email đến ' + r.to + '?'))
                      void submit(r);
                  }}
                >
                  Gửi lại
                </button>
              )}
            </>
          ) : (
            <>
              <div className="split40">
                <h2>{r.name}</h2>
                <button className="mint40" onClick={() => open(r)}>
                  <LuPencil /> Chỉnh sửa
                </button>
              </div>
              <p>Xem trước · mai@example.com</p>
              <article>
                <b>
                  Lingo<span>Step</span>
                </b>
                <h2>{fill(r.subject)}</h2>Chào Mai,<p>{fill(r.body)}</p>
                <span>{fill(r.label)}</span>
                <small>Đội ngũ LingoStep · Mỗi ngày một bước tiến</small>
              </article>
            </>
          )}
        </section>
      </div>
      <dialog
        ref={dialog}
        aria-labelledby="heading48"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="split40">
            <h2 id="heading48">
              {draft.id ? 'Chỉnh sửa mẫu' : 'Tạo mẫu email'}
            </h2>
            <button
              type="button"
              disabled={busy}
              aria-label="Đóng"
              className="icon40"
              onClick={() => dialog.current?.close()}
            >
              <LuX />
            </button>
          </div>
          <div className="fields48" key={draft.id ?? 0}>
            {(Object.keys(blank) as (keyof typeof blank)[]).map((k, i) => {
              const props = {
                required: true,
                value: draft[k],
                disabled: busy,
                onChange: (e: { target: { value: string } }) =>
                  edit({ ...draft, [k]: e.target.value }),
              };
              return (
                <label key={k}>
                  {
                    [
                      'Tên mẫu',
                      'Nhóm',
                      'Tiêu đề email',
                      'Nội dung',
                      'Nhãn nút',
                    ][i]
                  }
                  {k === 'body' ? (
                    <textarea {...props} rows={5} maxLength={5000} />
                  ) : (
                    <input
                      {...props}
                      maxLength={120}
                      pattern={String.raw`.*\S.*`}
                    />
                  )}
                </label>
              );
            })}
            <small>Biến có thể dùng · {'{tên}, {khóa học}, {học phí}'}</small>
          </div>
          {error && <p role="alert">{error}</p>}
          <div className="buttons48">
            <button
              type="button"
              disabled={busy}
              onClick={() => dialog.current?.close()}
            >
              Hủy
            </button>
            <button type="submit" disabled={busy}>
              <LuSave />
              {busy ? 'Đang lưu…' : 'Lưu mẫu'}
            </button>
          </div>
        </form>
      </dialog>
    </main>
  );
}
