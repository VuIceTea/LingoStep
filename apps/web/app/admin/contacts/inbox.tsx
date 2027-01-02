'use client';
import { positionMenu } from '../menu-position';
import { useEffect, useState, useRef, type CSSProperties } from 'react';
import {
  PiEnvelopeSimpleLight,
  PiFileTextLight,
  PiClockLight,
  PiCheckLight,
  PiArrowCounterClockwiseLight,
  PiDownloadSimpleLight,
  PiStarLight,
  PiPaperPlaneTiltLight,
  PiCaretDownLight,
} from 'react-icons/pi';
import { topics } from '../../contact/form';
import '../../support/support.css';
import './inbox.css';
type Contact = {
  id: number;
  revision: number;
  name: string;
  email: string;
  topic: string;
  title: string;
  body: string;
  created: string;
  owner_id: string | null;
  status: string;
  starred: boolean;
  replies: {
    id: number;
    body: string;
    author: string;
    state: string;
    created: string;
  }[];
};
type Data = {
  rows: Contact[];
  agents: { id: string; display_name: string }[];
  transport: string;
};
type Template = { title: string; body: string };
const api = '/api/auth/contacts',
  states = ['Tất cả liên hệ', 'Mới', 'Đang xử lý', 'Đã phản hồi'],
  keys = ['', 'new', 'working', 'answered'],
  colors = ['#774bd7', '#266cce', '#cd6b0c', '#008468'];
const date = (s: string) =>
  new Date(s).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
function badge(r: Contact) {
  const k = keys.indexOf(r.status);
  return <span className={'tag43 s' + k}>{states[k]}</span>;
}
function Menu({
  items,
  index,
  choose,
  label,
}: {
  items: string[];
  index: number;
  choose: (i: number) => void;
  label?: string;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  return (
    <details
      ref={ref}
      className="drop47"
      onKeyDown={(e) => {
        if (e.key === 'Escape') ref.current!.open = false;
      }}
    >
      <summary>
        {label || items[index]}
        <PiCaretDownLight />
      </summary>
      <div ref={positionMenu}>
        {items.map((v, i) => (
          <button
            type="button"
            key={i}
            className={index === i ? 'picked' : ''}
            onClick={() => {
              ref.current!.open = false;
              choose(i);
            }}
          >
            {v}
            {i === index && <PiCheckLight />}
          </button>
        ))}
      </div>
    </details>
  );
}
export default function Inbox() {
  const [data, set] = useState<Data>(),
    [templates, lib] = useState<Template[]>([]),
    [state, filter] = useState(0),
    [cat, category] = useState(0),
    [q, search] = useState(''),
    [fav, star] = useState(false),
    [id, select] = useState(0),
    [drafts, write] = useState<Record<number, string>>({}),
    [busy, lock] = useState(false),
    [notice, say] = useState(''),
    [error, warn] = useState('');
  const text = useRef<HTMLTextAreaElement>(null),
    seq = useRef(0);
  async function load() {
    const n = ++seq.current;
    try {
      const res = await fetch(api);
      if (!res.ok) throw Error();
      const d = await res.json();
      if (n === seq.current) {
        set(d);
        warn('');
      }
    } catch {
      if (n === seq.current)
        warn('Không tải được hộp thư. Kiểm tra quyền truy cập hoặc thử lại.');
    }
  }
  useEffect(() => {
    function find(e: Event) {
      search((e as CustomEvent<string>).detail);
    }
    function close(e: Event) {
      document
        .querySelectorAll<HTMLDetailsElement>('.drop47[open]')
        .forEach((el) => {
          if (!el.contains(e.target as Node)) el.open = false;
        });
    }
    void load();
    fetch('/api/auth/admin-support?view=templates')
      .then((r) => (r.ok ? r.json() : []))
      .then(lib)
      .catch(() => lib([]));
    window.addEventListener('admin-search', find);
    document.addEventListener('pointerdown', close);
    window.addEventListener('focus', load);
    return () => {
      seq.current++;
      window.removeEventListener('admin-search', find);
      document.removeEventListener('pointerdown', close);
      window.removeEventListener('focus', load);
    };
  }, []);
  function reset() {
    filter(0);
    category(0);
    star(false);
    search('');
    say('');
    const input = document.querySelector<HTMLInputElement>(
      '#admin14 .head14 input',
    );
    if (input) input.value = '';
    void load();
  }
  if (!data)
    return (
      <main>
        {error || 'Đang tải hộp thư…'}
        {error && <button onClick={load}>Thử lại</button>}
      </main>
    );
  const { rows, agents, transport } = data,
    types = ['Mọi chủ đề', ...topics],
    staff = ['Chưa phân công', ...agents.map((a) => a.display_name)];
  const list = rows.filter(
    (x) =>
      (!state || x.status === keys[state]) &&
      (!cat || x.topic === types[cat]) &&
      (!fav || x.starred) &&
      [x.name, x.email, x.title, x.body]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const r = list.find((x) => x.id === id) ?? list[0],
    draft = drafts[r?.id] ?? '',
    owner = agents.findIndex((a) => a.id === r?.owner_id) + 1;
  async function change(action: string, extra: Record<string, unknown>) {
    if (busy) return;
    lock(true);
    say('');
    try {
      const res = await fetch(api, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          id: r.id,
          revision: r.revision,
          ...extra,
        }),
      });
      if (res.status === 409)
        say(
          'Thư vừa thay đổi hoặc đang gửi. Vui lòng kiểm tra lịch sử trước khi thử lại.',
        );
      else if (!res.ok)
        say(
          action === 'reply'
            ? 'Không xác nhận được việc gửi email. Kiểm tra lịch sử và cấu hình SMTP.'
            : 'Không thể cập nhật liên hệ.',
        );
      else {
        select(r.id);
        if (action === 'reply') {
          const result = await res.json();
          say(
            result.transport === 'smtp'
              ? 'Máy chủ email đã nhận phản hồi.'
              : 'Đã tạo thư thử trên máy chủ, chưa gửi email thật.',
          );
          write((prev) => ({ ...prev, [r.id]: '' }));
        }
        if (action !== 'star') filter(0);
      }
    } catch {
      say('Kết nối bị gián đoạn. Kiểm tra lịch sử trước khi thử lại.');
    } finally {
      await load();
      lock(false);
    }
  }
  function csv() {
    const lines = [
      [
        'Mã',
        'Họ tên',
        'Email',
        'Chủ đề',
        'Tiêu đề',
        'Nội dung',
        'Ngày nhận',
        'Trạng thái',
        'Phụ trách',
        'Gắn sao',
      ],
      ...list.map((x) => [
        String(x.id),
        x.name,
        x.email,
        x.topic,
        x.title,
        x.body,
        date(x.created),
        states[keys.indexOf(x.status)],
        agents.find((a) => a.id === x.owner_id)?.display_name ??
          'Chưa phân công',
        x.starred ? 'Có' : 'Không',
      ]),
    ];
    const value = (s: string) =>
      '"' +
      (/^[\s\u0000-\u001f]*[=+@-]/.test(s) ? "'" : '') +
      s.replaceAll('"', '""') +
      '"';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob(
        ['\ufeff' + lines.map((l) => l.map(value).join(',')).join('\r\n')],
        { type: 'text/csv;charset=utf-8' },
      ),
    );
    a.download = 'Lien-he-LingoStep.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  return (
    <main id="contacts47">
      <div inert={busy}>
        <div className="split40">
          <div>
            <h1>Liên hệ và góp ý</h1>
            <p>
              Tiếp nhận ý kiến từ website, phân công xử lý và phản hồi người
              gửi.
            </p>
          </div>
          <div className="actions40">
            <button className="bt40" onClick={reset}>
              <PiArrowCounterClockwiseLight /> Đặt lại
            </button>
            <button className="primary40" onClick={csv} disabled={!list.length}>
              <PiDownloadSimpleLight /> Xuất CSV
            </button>
          </div>
        </div>
        <div className="stats42">
          {states.map((s, i) => {
            const Icon = [PiEnvelopeSimpleLight, PiFileTextLight, PiClockLight, PiCheckLight][i];
            return (
              <button
                key={s}
                style={{ '--c': colors[i] } as CSSProperties}
                className={state === i ? 'active' : ''}
                onClick={() => filter(i)}
              >
                <span>
                  <i>
                    <Icon />
                  </i>
                  {s}
                </span>
                <b>{rows.filter((x) => !i || x.status === keys[i]).length}</b>
                <small>
                  {
                    [
                      'Từ biểu mẫu website',
                      'Chờ tiếp nhận',
                      'Đang theo dõi',
                      'Đã trả lời người gửi',
                    ][i]
                  }
                </small>
              </button>
            );
          })}
        </div>
        {(notice || error) && <p role="status">{error || notice}</p>}
        <div className="desk43">
          <section className="box40">
            <h2>
              Hộp thư <span className="count40">{list.length}</span>
            </h2>
            <div className="tools43">
              <Menu items={types} index={cat} choose={category} />
              <button
                className={fav ? 'fav47' : ''}
                title="Chỉ xem thư đã gắn sao"
                aria-pressed={fav}
                onClick={() => star(!fav)}
              >
                <PiStarLight />
              </button>
            </div>
            <div id="tickets43">
              {!list.length && <p>Không có liên hệ phù hợp.</p>}
              {list.map((x) => (
                <button
                  className={'ticket43 ' + (x === r ? 'sel' : '')}
                  key={x.id}
                  onClick={() => {
                    select(x.id);
                    say('');
                  }}
                >
                  <span className="split40">
                    <b>
                      {x.starred ? '★ ' : ''}
                      {x.name}
                    </b>
                    <small>{date(x.created)}</small>
                  </span>
                  <span className="subject47">{x.title}</span>
                  <span className="split40">
                    <small>{x.topic}</small>
                    {badge(x)}
                  </span>
                </button>
              ))}
            </div>
          </section>
          <section className="box40" id="detail43" key={r?.id}>
            {!r ? (
              <>
                <h2>Không tìm thấy thư</h2>
                <p>Thử thay đổi chủ đề hoặc từ khóa tìm kiếm.</p>
                <button className="mint40" onClick={reset}>
                  Đặt lại bộ lọc
                </button>
              </>
            ) : (
              <>
                <div className="split40">
                  <div className="actions40">
                    <span className="count40">{r.topic}</span>
                    <small>#LH-{r.id}</small>
                  </div>
                  <button
                    className={'icon40 ' + (r.starred ? 'fav47' : '')}
                    title="Gắn hoặc bỏ sao"
                    aria-pressed={r.starred}
                    onClick={() => change('star', { starred: !r.starred })}
                  >
                    <PiStarLight />
                  </button>
                </div>
                <h2>{r.title}</h2>
                <div className="split40">
                  <div className="actions40">
                    <span
                      className="face43"
                      style={{
                        background: colors[r.id % 4] + '18',
                        color: colors[r.id % 4],
                      }}
                    >
                      {r.name
                        .split(/\s+/)
                        .slice(-2)
                        .map((v) => v[0])
                        .join('')}
                    </span>
                    <div>
                      <b>{r.name}</b>
                      <br />
                      <small>{r.email}</small>
                    </div>
                  </div>
                  <small>{date(r.created)}</small>
                </div>
                <div className="letter47">{r.body}</div>
                <div className="manage47">
                  <div>
                    <small>Người phụ trách</small>
                    <Menu
                      items={staff}
                      index={owner}
                      label={
                        r.owner_id && !owner
                          ? 'Tài khoản không hoạt động'
                          : undefined
                      }
                      choose={(i) =>
                        change('assign', { owner: agents[i - 1]?.id ?? null })
                      }
                    />
                  </div>
                  <div>
                    <small>Trạng thái</small>
                    {r.status === 'answered' ? (
                      badge(r)
                    ) : (
                      <Menu
                        items={states.slice(1, 3)}
                        index={keys.indexOf(r.status) - 1}
                        choose={(i) =>
                          change('status', { status: keys[i + 1] })
                        }
                      />
                    )}
                  </div>
                </div>
                {r.replies.map((x) => (
                  <div className="answer47" key={x.id}>
                    <div className="split40">
                      <b>{x.author}</b>
                      <small>
                        {x.state === 'sent'
                          ? 'Đã gửi'
                          : x.state === 'preview'
                            ? 'Thư thử'
                            : x.state === 'failed'
                              ? 'Gửi thất bại'
                              : 'Đang chờ xác nhận'}{' '}
                        · {date(x.created)}
                      </small>
                    </div>
                    <p>{x.body}</p>
                  </div>
                ))}
                <form
                  id="compose47"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void change('reply', { body: draft });
                  }}
                >
                  <label htmlFor="msg47">
                    <PiEnvelopeSimpleLight /> Phản hồi {r.name}
                  </label>
                  <textarea
                    ref={text}
                    id="msg47"
                    maxLength={2000}
                    rows={4}
                    value={draft}
                    placeholder="Nhập nội dung phản hồi…"
                    onChange={(e) =>
                      write({ ...drafts, [r.id]: e.target.value })
                    }
                  />
                  <div className="split40">
                    {templates.length > 0 ? (
                      <Menu
                        label="Chèn mẫu"
                        index={-1}
                        items={templates.map((t) => t.title)}
                        choose={(i) => {
                          const next = [
                            draft,
                            templates[i].body.replaceAll('{tên}', () => r.name),
                          ]
                            .filter(Boolean)
                            .join('\n');
                          if (next.length > 2000)
                            return say('Nội dung vượt quá 2.000 ký tự.');
                          write({ ...drafts, [r.id]: next });
                          text.current?.focus();
                        }}
                      />
                    ) : (
                      <small>Không có mẫu phản hồi</small>
                    )}
                    <div className="actions40">
                      <small>{draft.length} / 2000</small>
                      <button
                        id="send47"
                        disabled={
                          busy || !draft.trim() || transport === 'disabled'
                        }
                        className="primary40"
                      >
                        <PiPaperPlaneTiltLight />
                        {busy
                          ? 'Đang xử lý…'
                          : transport === 'file'
                            ? 'Tạo thư thử'
                            : transport === 'disabled'
                              ? 'Email chưa bật'
                              : 'Gửi phản hồi'}
                      </button>
                    </div>
                  </div>
                </form>
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
