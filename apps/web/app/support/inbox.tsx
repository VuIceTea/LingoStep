'use client';
import { Pick } from '../admin/pick';
import { useEffect, useState, useRef, type CSSProperties } from 'react';
import {
  PiPaperclipLight,
  PiStarLight,
  PiStarFill,
  PiHeadsetLight,
  PiEnvelopeSimpleLight,
  PiClockLight,
  PiCheckLight,
  PiUsersLight,
  PiCaretDownLight,
  PiFlagLight,
  PiFileTextLight,
  PiXLight,
  PiArrowsClockwiseLight,
} from 'react-icons/pi';
import './support.css';
type Ticket = {
  id: number;
  title: string;
  topic: string;
  name: string;
  status: string;
  owner_id?: string | null;
  urgent?: boolean;
  rating: number | null;
  feedback: string | null;
  revision?: number;
  messages: {
    id: number;
    filename: string | null;
    mime: string | null;
    body: string;
    created: string;
    name: string;
    student: boolean;
    internal: boolean;
  }[];
};
type Data = { agents: { id: string; display_name: string }[]; rows: Ticket[] };
const topics = [
    'Thanh toán',
    'Khóa học',
    'Tài khoản',
    'Chứng chỉ',
    'Góp ý',
    'Khác',
  ],
  keys = ['', 'new', 'working', 'resolved'],
  labels = ['Tất cả yêu cầu', 'Mới', 'Đang xử lý', 'Đã giải quyết'],
  colors = ['#774bd7', '#266cce', '#cd6b0c', '#008468'];
import { Tools, type Template } from './tools';
const date = (s: string) =>
  new Date(s).toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  });
function avatar(t: Ticket) {
  return (
    <span
      className="face43"
      style={{ color: colors[t.id % 4], background: colors[t.id % 4] + '20' }}
    >
      {t.name
        .split(' ')
        .slice(-2)
        .map((n) => n[0])
        .join('')}
    </span>
  );
}
type Menu = {
  title: string;
  items: string[];
  selected: number;
  choose: (n: number) => void;
};
function Attachment({ file, pick }: { file?: File; pick: (f?: File) => void }) {
  return (
    <div className="attach44">
      <label>
        <PiPaperclipLight /> {file?.name || 'Đính kèm ảnh hoặc tài liệu'}
        <input
          type="file"
          accept=".png,.jpg,.jpeg,.webp,.pdf,.docx,.xlsx,.pptx,.txt"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            if (f.size > 10485760) return alert('Tệp vượt quá 10 MB.');
            pick(f);
          }}
        />
      </label>
      {file ? (
        <button type="button" aria-label="Bỏ tệp" onClick={() => pick()}>
          <PiXLight />
        </button>
      ) : (
        <small>Tối đa 10 MB</small>
      )}
    </div>
  );
}
function Rating({
  t,
  admin,
  rate,
}: {
  t: Ticket;
  admin: boolean;
  rate: (n: number, f: string) => void;
}) {
  const [stars, choose] = useState(0),
    [feedback, edit] = useState('');
  if (!t.rating && (admin || t.status !== 'resolved')) return null;
  return (
    <div className="rating44">
      <b>
        {t.rating
          ? 'Đánh giá của học viên'
          : 'Bạn hài lòng với hỗ trợ này không?'}
      </b>
      <div>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            disabled={!!t.rating}
            aria-label={n + ' sao'}
            aria-pressed={n === (t.rating || stars)}
            onClick={() => choose(n)}
          >
            {n <= (t.rating || stars) ? (
              <PiStarFill color="#ffb52b" />
            ) : (
              <PiStarLight />
            )}
          </button>
        ))}
      </div>
      {t.rating ? (
        <p>
          {t.rating}/5 · {t.feedback || 'Đã đánh giá'}
        </p>
      ) : (
        <>
          <textarea
            maxLength={1000}
            value={feedback}
            onChange={(e) => edit(e.target.value)}
            placeholder="Chia sẻ thêm về trải nghiệm của bạn (không bắt buộc)"
          />
          <button
            className="primary40"
            disabled={!stars}
            onClick={() => rate(stars, feedback)}
          >
            Gửi đánh giá
          </button>
        </>
      )}
    </div>
  );
}
export default function Inbox({ admin = false }: { admin?: boolean }) {
  const path = admin ? '/api/auth/admin-support' : '/api/auth/support';
  const [data, set] = useState<Data>(),
    [id, select] = useState(0),
    [state, filter] = useState(0),
    [topic, category] = useState(''),
    [owner, assign] = useState('*'),
    [query, search] = useState(''),
    [busy, lock] = useState(false),
    [error, warn] = useState(''),
    [notice, say] = useState(''),
    [note, mode] = useState(false),
    [drafts, write] = useState<Record<string, string>>({}),
    [menu, options] = useState<Menu | null>(null);
  const [files, attach] = useState<Record<string, File | undefined>>({});
  const [tab, page] = useState(admin ? 0 : 2),
    [templates, library] = useState<Template[]>([]),
    [version, reload] = useState(0),
    [failure, failed] = useState(false);
  const used = useRef<Record<string, number[]>>({});
  const reply = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!admin) return;
    const controller = new AbortController();
    fetch(path + '?view=templates', { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw Error();
        return res.json();
      })
      .then((items) => {
        library(items);
        failed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) failed(true);
      });
    return () => controller.abort();
  }, [admin, path, version]);
  const sequence = useRef(0);
  const pop = useRef<HTMLDialogElement>(null),
    create = useRef<HTMLDialogElement>(null),
    detail = useRef<HTMLElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    if (admin && new URLSearchParams(location.search).has('ticket')) page(2);
    select(Number(new URLSearchParams(location.search).get('ticket')) || 0);
    function load() {
      const n = ++sequence.current;
      fetch(path, { signal: controller.signal })
        .then(async (res) => {
          if (!res.ok) throw Error();
          const next: Data = await res.json();
          if (n === sequence.current) {
            set(next);
            select((old) => old || next.rows[0]?.id || 0);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted)
            warn(
              admin
                ? 'Không thể tải yêu cầu. Kiểm tra quyền quản trị.'
                : 'Vui lòng đăng nhập bằng tài khoản học viên để gửi yêu cầu.',
            );
        });
    }
    load();
    let timer: number | undefined;
    function live() {
      clearTimeout(timer);
      timer = window.setTimeout(load, 180);
    }
    window.addEventListener('support-changed', live);
    window.addEventListener('focus', live);
    function find(e: Event) {
      search((e as CustomEvent<string>).detail);
    }
    window.addEventListener('admin-search', find);
    return () => {
      controller.abort();
      clearTimeout(timer);
      window.removeEventListener('support-changed', live);
      window.removeEventListener('focus', live);
      window.removeEventListener('admin-search', find);
    };
  }, [path, admin]);
  if (!data)
    return (
      <main className="wrap" style={{ paddingBlock: 50 }}>
        {error || 'Đang tải yêu cầu…'}{' '}
        {error && !admin && <a href="/login">Đăng nhập →</a>}
      </main>
    );
  const { rows, agents } = data;
  const results = rows.filter(
    (t) =>
      (!state || t.status === keys[state]) &&
      (!topic || topic === t.topic) &&
      (owner === '*' || owner === (t.owner_id ?? '')) &&
      [t.name, t.title, '#HT-' + t.id, ...t.messages.map((m) => m.body)]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const t = results.find((x) => x.id === id) ?? results[0],
    idx = keys.indexOf(t?.status),
    internal = admin && note,
    draft = t?.id + ':' + internal,
    body = drafts[draft] ?? '';
  const names = ['Chưa phân công', ...agents.map((a) => a.display_name)],
    ids = ['', ...agents.map((a) => a.id)];
  function reset() {
    filter(0);
    category('');
    assign('*');
    search('');
    const input = document.querySelector<HTMLInputElement>(
      '#admin14 .head14 input, #admin14 header input',
    );
    if (input) input.value = '';
  }
  function pick(
    title: string,
    items: string[],
    selected: number,
    choose: Menu['choose'],
  ) {
    options({ title, items, selected, choose });
    pop.current?.showModal();
  }
  function changeTab(i: number) {
    reset();
    say('');
    page(i);
  }
  function applyTemplate(x: Template, target: Ticket) {
    const key = target.id + ':false';
    const value = [drafts[key], x.body.replaceAll('{tên}', () => target.name)]
      .filter(Boolean)
      .join('\n');
    if (value.length > 4000)
      return say('Nội dung sau khi chèn vượt quá 4.000 ký tự.');
    const ids = new Set(used.current[key]);
    ids.add(x.id);
    if (ids.size > 50)
      return say('Chỉ có thể dùng tối đa 50 mẫu trong một phản hồi.');
    used.current[key] = Array.from(ids);
    write((prev) => ({ ...prev, [key]: value }));
    mode(false);
    select(target.id);
    if (tab !== 2) changeTab(2);
    requestAnimationFrame(() => reply.current?.focus());
  }
  function chooseTicket(x: Template) {
    const open = data!.rows.filter((y) => y.status !== 'resolved');
    if (!open.length) return say('Chưa có yêu cầu đang mở để chèn mẫu.');
    pick(
      'Chọn yêu cầu để chèn mẫu',
      open.map((y) => '#HT-' + y.id + ' · ' + y.name + ' · ' + y.title),
      -1,
      (i) => applyTemplate(x, open[i]),
    );
  }
  function insert() {
    if (!templates.length)
      return say('Chưa có mẫu phản hồi. Vui lòng tạo mẫu trước.');
    pick(
      'Chèn mẫu phản hồi',
      templates.map((x) => x.title + ' · ' + x.topic),
      -1,
      (i) => applyTemplate(templates[i], t),
    );
  }
  async function save(action = '', extra: Record<string, unknown> = {}) {
    if (busy) return;
    lock(true);
    warn('');
    say('');
    let saved = false;
    try {
      if (action) {
        const fileKey = action === 'create' ? 'create' : draft;
        const file = ['create', 'note', 'reply'].includes(action)
          ? files[fileKey]
          : undefined;
        const payload = JSON.stringify({
          action,
          ...(action === 'create'
            ? {}
            : { id: t.id, ...(admin ? { revision: t.revision } : {}) }),
          ...(admin && action === 'reply'
            ? { templates: used.current[draft] }
            : {}),
          ...extra,
        });
        const form = new FormData();
        if (file) {
          form.set('file', file);
          form.set('payload', payload);
        }
        const res = await fetch(path, {
          method: 'POST',
          headers: file ? undefined : { 'Content-Type': 'application/json' },
          body: file ? form : payload,
        });
        if (!res.ok)
          return warn(
            file && [400, 413].includes(res.status)
              ? 'Tệp không hợp lệ. Chọn JPG, PNG, WebP, PDF, TXT, DOCX, XLSX hoặc PPTX tối đa 10 MB.'
              : res.status === 409
                ? 'Yêu cầu đã thay đổi. Bấm làm mới trước khi thử lại.'
                : res.status === 403
                  ? 'Bạn không có quyền xử lý yêu cầu này.'
                  : 'Không thể lưu. Kiểm tra nội dung và trạng thái yêu cầu.',
          );
        const result = await res.json();
        saved = true;
        if (file) attach((prev) => ({ ...prev, [fileKey]: undefined }));
        select(result.id);
        reset();
        if (admin && action === 'reply') {
          delete used.current[draft];
          reload((v) => v + 1);
        }
        if (action === 'reply' || action === 'note')
          write((prev) => ({ ...prev, [draft]: '' }));
        if (action === 'create') {
          create.current?.close();
          create.current?.querySelector('form')?.reset();
        }
      }
      const n = ++sequence.current;
      const res = await fetch(path);
      if (!res.ok) throw Error();
      const fresh = await res.json();
      if (n === sequence.current) set(fresh);
      say(
        action === 'reply'
          ? 'Đã gửi phản hồi.'
          : action === 'note'
            ? 'Đã lưu ghi chú nội bộ.'
            : 'Đã cập nhật danh sách.',
      );
    } catch {
      warn(
        saved
          ? 'Đã lưu. Hãy làm mới để tải dữ liệu.'
          : 'Mất kết nối. Hãy làm mới để kiểm tra.',
      );
    } finally {
      lock(false);
    }
  }
  return (
    <main id="support43" className={admin ? '' : 'wrap learner43'}>
      <div inert={busy}>
        {admin ? (
          <Tools
            tab={tab}
            change={changeTab}
            topics={topics}
            templates={templates}
            refresh={() => reload((v) => v + 1)}
            insert={chooseTicket}
            query={query}
          />
        ) : (
          <div className="split40">
            <div>
              <h1>{admin ? 'Hỗ trợ học viên' : 'Yêu cầu hỗ trợ'}</h1>
              <p>
                {admin
                  ? 'Tiếp nhận yêu cầu, phản hồi học viên và theo dõi tiến độ xử lý.'
                  : 'Gửi câu hỏi và theo dõi phản hồi từ LingoStep.'}
              </p>
            </div>
            <div className="actions40">
              <button className="icon40" title="Làm mới" onClick={() => save()}>
                <PiArrowsClockwiseLight />
              </button>
              {
                <button
                  className="primary40"
                  onClick={() => {
                    warn('');
                    create.current?.showModal();
                  }}
                >
                  ＋ Tạo yêu cầu
                </button>
              }
            </div>
          </div>
        )}
        {failure && (
          <button onClick={() => reload((v) => v + 1)}>
            Không tải được mẫu. Thử lại
          </button>
        )}
        <p role="status">{error || notice}</p>
        {tab === 2 && (
          <>
            <div className="stats42">
              {labels.map((s, i) => {
                const Icon = [PiHeadsetLight, PiEnvelopeSimpleLight, PiClockLight, PiCheckLight][i];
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
                    <b>
                      {rows.filter((x) => !i || x.status === keys[i]).length}
                    </b>
                    <small>
                      {
                        [
                          'Tổng số yêu cầu',
                          'Chờ tiếp nhận',
                          'Đang hỗ trợ học viên',
                          'Đã hoàn tất hỗ trợ',
                        ][i]
                      }
                    </small>
                  </button>
                );
              })}
            </div>
            <div className="desk43">
              <section className="box40">
                <h2>
                  Yêu cầu hỗ trợ{' '}
                  <span className="count40">{results.length}</span>
                </h2>
                <div className="tools43">
                  {admin ? (
                    <Pick
                      title="Chủ đề"
                      items={['Tất cả chủ đề', ...topics]}
                      value={topics.indexOf(topic) + 1}
                      choose={(i) => category(topics[i - 1] || '')}
                    >
                      {topic || 'Chủ đề'}
                    </Pick>
                  ) : (
                    <button
                      onClick={() =>
                        pick(
                          'Chủ đề',
                          ['Tất cả chủ đề', ...topics],
                          topics.indexOf(topic) + 1,
                          (i) => category(topics[i - 1] || ''),
                        )
                      }
                    >
                      {topic || 'Chủ đề'}
                      <PiCaretDownLight />
                    </button>
                  )}
                  {admin && (
                    <Pick
                      title="Người xử lý"
                      items={['Tất cả', ...names]}
                      value={ids.indexOf(owner) + 1}
                      choose={(i) => assign(ids[i - 1] ?? '*')}
                    >
                      {names[ids.indexOf(owner)] || 'Người xử lý'}
                    </Pick>
                  )}
                </div>
                <div id="tickets43">
                  {results.map((x) => (
                    <button
                      key={x.id}
                      className={'ticket43 ' + (t === x ? 'sel' : '')}
                      onClick={() => {
                        select(x.id);
                        mode(false);
                        if (innerWidth <= 900)
                          detail.current?.scrollIntoView({ block: 'center' });
                      }}
                    >
                      <span className="split40">
                        <span className="person43">
                          {avatar(x)}
                          {x.name}
                        </span>
                        <small>{date(x.messages.at(-1)!.created)}</small>
                      </span>
                      <strong>{x.title}</strong>
                      <span className="split40">
                        <small>
                          #HT-{x.id} · {x.topic}
                        </small>
                        <span className={'tag43 s' + keys.indexOf(x.status)}>
                          {labels[keys.indexOf(x.status)]}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
              <section className="box40" id="detail43" ref={detail}>
                {!t ? (
                  <>
                    <h2>
                      {rows.length
                        ? 'Không tìm thấy yêu cầu'
                        : 'Chưa có yêu cầu hỗ trợ'}
                    </h2>
                    {!!rows.length && (
                      <button className="mint40" onClick={reset}>
                        Đặt lại bộ lọc
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <div className="split40">
                      <div className="actions40">
                        <b style={{ color: '#008468' }}>#HT-{t.id}</b>
                        <span className="tag43">{t.topic}</span>
                      </div>
                      {admin && (
                        <Pick
                          className={'tag43 ' + (t.urgent ? 'urgent43' : '')}
                          title="Mức ưu tiên"
                          items={['Bình thường', 'Ưu tiên cao']}
                          value={Number(t.urgent)}
                          choose={(i) => save('priority', { urgent: !!i })}
                        >
                          <PiFlagLight />
                          {t.urgent ? 'Ưu tiên cao' : 'Bình thường'}
                        </Pick>
                      )}
                    </div>
                    <h2>{t.title}</h2>
                    <div className="person43">
                      {avatar(t)}
                      <div>
                        <b>{t.name}</b>
                        <span className="sub43">
                          Học viên · Gửi lúc {date(t.messages[0].created)}
                        </span>
                      </div>
                    </div>
                    {admin && (
                      <div className="tools43">
                        <Pick
                          title="Phân công xử lý"
                          items={names}
                          value={ids.indexOf(t.owner_id ?? '')}
                          choose={(i) =>
                            save('assign', { owner: ids[i] || null })
                          }
                        >
                          <PiUsersLight />
                          {names[ids.indexOf(t.owner_id ?? '')] ??
                            'Tài khoản không hoạt động'}
                        </Pick>
                        <Pick
                          title="Trạng thái yêu cầu"
                          items={labels.slice(1)}
                          value={idx - 1}
                          choose={(i) =>
                            save('status', { status: keys[i + 1] })
                          }
                        >
                          <PiClockLight />
                          {labels[idx]}
                        </Pick>
                      </div>
                    )}
                    <div className="thread43">
                      {t.messages.map((m) => (
                        <div
                          key={m.id}
                          className={
                            'bub43 ' +
                            (m.internal
                              ? 'note'
                              : m.student !== admin
                                ? 'mine'
                                : '')
                          }
                        >
                          <small>
                            <b>{m.name}</b>　{date(m.created)}
                            {m.internal ? ' · Chỉ Admin thấy' : ''}
                          </small>
                          {m.body}
                          {m.filename && (
                            <a
                              className="download44"
                              href={path + '?file=' + m.id}
                              download={m.filename}
                            >
                              {m.mime?.startsWith('image/') && (
                                <img
                                  loading="lazy"
                                  src={path + '?file=' + m.id}
                                  alt="Ảnh đính kèm"
                                />
                              )}
                              <span>↓ {m.filename}</span>
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                    <Rating
                      key={t.id}
                      t={t}
                      admin={admin}
                      rate={(rating, feedback) =>
                        save('rate', { rating, feedback })
                      }
                    />
                    {idx === 3 ? (
                      <div className="split40">
                        <b>Đã giải quyết</b>
                        {admin && (
                          <button
                            className="mint40"
                            onClick={() =>
                              save('status', { status: 'working' })
                            }
                          >
                            Mở lại yêu cầu
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="compose43">
                        {admin && (
                          <div className="actions40">
                            {['Phản hồi học viên', 'Ghi chú nội bộ'].map(
                              (v, i) => (
                                <button
                                  key={v}
                                  className={
                                    'plain40 ' +
                                    (internal === !!i ? 'active' : '')
                                  }
                                  onClick={() => mode(!!i)}
                                >
                                  {v}
                                </button>
                              ),
                            )}
                          </div>
                        )}
                        <Attachment
                          file={files[draft]}
                          pick={(f) =>
                            attach((prev) => ({ ...prev, [draft]: f }))
                          }
                        />
                        <textarea
                          ref={reply}
                          rows={3}
                          maxLength={4000}
                          placeholder={
                            internal
                              ? 'Ghi chú chỉ dành cho Admin…'
                              : 'Nhập nội dung phản hồi…'
                          }
                          value={body}
                          onChange={(e) => {
                            if (!e.target.value.trim())
                              delete used.current[draft];
                            write({ ...drafts, [draft]: e.target.value });
                          }}
                        />
                        <div className="split40">
                          {internal ? (
                            <small>Học viên không thấy ghi chú này.</small>
                          ) : admin ? (
                            <button className="plain40" onClick={insert}>
                              <PiFileTextLight />
                              Chèn mẫu
                            </button>
                          ) : (
                            <span />
                          )}
                          <button
                            className="primary40"
                            disabled={!body.trim()}
                            onClick={() =>
                              save(internal ? 'note' : 'reply', { body })
                            }
                          >
                            <PiEnvelopeSimpleLight />
                            {internal ? 'Lưu ghi chú' : 'Gửi phản hồi'}
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </section>
            </div>
          </>
        )}{' '}
      </div>
      <dialog ref={pop} id="pop40">
        <div className="split40">
          <h2>{menu?.title}</h2>
          <button
            className="icon40"
            aria-label="Đóng"
            onClick={() => pop.current?.close()}
          >
            <PiXLight />
          </button>
        </div>
        <div id="opts43">
          {menu?.items.map((v, i) => (
            <button
              key={i}
              className={menu.selected === i ? 'selected' : ''}
              onClick={() => {
                pop.current?.close();
                menu.choose(i);
              }}
            >
              {menu.selected === i && <PiCheckLight />}
              {v}
            </button>
          ))}
        </div>
      </dialog>
      <dialog ref={create}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save(
              'create',
              Object.fromEntries(new FormData(e.currentTarget)),
            );
          }}
        >
          <div className="split40">
            <h2>Tạo yêu cầu hỗ trợ</h2>
            <button
              type="button"
              className="icon40"
              aria-label="Đóng"
              onClick={() => create.current?.close()}
            >
              <PiXLight />
            </button>
          </div>
          <label>
            Chủ đề
            <select name="topic">
              {topics.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Tiêu đề
            <input name="title" required maxLength={160} />
          </label>
          <label>
            Nội dung
            <textarea
              name="body"
              required
              rows={6}
              maxLength={4000}
              placeholder="Mô tả vấn đề bạn gặp phải…"
            />
          </label>
          <Attachment
            file={files.create}
            pick={(f) => attach((prev) => ({ ...prev, create: f }))}
          />
          <p className="hint40">
            Không gửi mật khẩu, thông tin thẻ hoặc mã OTP.
          </p>
          <p role="alert">{error}</p>
          <button className="primary40" disabled={busy}>
            Gửi yêu cầu
          </button>
        </form>
      </dialog>
    </main>
  );
}
