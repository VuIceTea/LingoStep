'use client';
import { useState, useRef, useEffect, type CSSProperties } from 'react';
import {
  PiStackLight,
  PiCheckLight,
  PiPencilSimpleLineLight,
  PiPauseLight,
  PiSquaresFourLight,
  PiUsersLight,
  PiBookOpenLight,
  PiReceiptLight,
  PiClipboardTextLight,
  PiCertificateLight,
  PiFolderLight,
  PiEyeLight,
  PiPlusLight,
  PiXLight,
  PiCaretDownLight,
  PiCaretUpLight,
  PiDotsSixVerticalLight,
  PiArrowUpLight,
  PiArrowDownLight,
} from 'react-icons/pi';
import { Questions, type Question } from '../../faq/questions';
type Row = Question & { status: 'draft' | 'published' | 'hidden' };
type Board = { revision: number; topics: string[]; rows: Row[] };
const path = '/api/auth/admin-faq',
  colors = ['#7355d8', '#008468', '#2776ce', '#ca6b0b', '#be487e', '#008899'],
  states = ['all', 'published', 'draft', 'hidden'] as const,
  labels = ['Tổng câu hỏi', 'Đã xuất bản', 'Bản nháp', 'Đã ẩn'];
function tint(i: number) {
  return { '--c': colors[i % 6] } as CSSProperties;
}
export default function Editor() {
  const [data, set] = useState<Board>(),
    [state, filter] = useState(0),
    [topic, choose] = useState(''),
    [q, search] = useState(''),
    [opened, expand] = useState(''),
    [mode, change] = useState<'topic' | 'edit' | 'preview'>('preview'),
    [row, select] = useState<Row>(),
    [busy, lock] = useState(false),
    [error, warn] = useState(''),
    [over, hover] = useState(''),
    [msg, say] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(path, { signal: ctrl.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const d: Board = await r.json();
        set(d);
        expand(d.rows[0]?.id ?? '');
      })
      .catch(() => {
        if (!ctrl.signal.aborted)
          warn('Không thể tải FAQ. Hãy kiểm tra quyền quản trị và tải lại.');
      });
    function find(e: Event) {
      search((e as CustomEvent<string>).detail);
    }
    window.addEventListener('admin-search', find);
    return () => {
      ctrl.abort();
      window.removeEventListener('admin-search', find);
    };
  }, []);
  function reset() {
    filter(0);
    choose('');
    search('');
    const input = document.querySelector<HTMLInputElement>(
      '#admin14 header input',
    );
    if (input) input.value = '';
  }
  function open(next: typeof mode, item?: Row) {
    warn('');
    select(item);
    change(next);
    dialog.current?.querySelector('form')?.reset();
    dialog.current?.showModal();
  }
  async function save(body: Record<string, string>) {
    if (!data || busy) return;
    lock(true);
    warn('');
    say('');
    try {
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, revision: data.revision }),
      });
      if (!res.ok)
        return warn(
          res.status === 409
            ? 'FAQ đã thay đổi ở phiên khác. Vui lòng tải lại.'
            : res.status === 400
              ? 'Kiểm tra dữ liệu hoặc tên chủ đề bị trùng.'
              : 'Không thể lưu. Kiểm tra quyền quản trị.',
        );
      const next: Board = await res.json();
      set(next);
      dialog.current?.close();
      if (body.action !== 'move') {
        reset();
        if (body.action === 'topic') choose(body.topic);
        else expand(body.id ?? next.rows[0].id);
      }
      say(
        body.action === 'move'
          ? 'Đã lưu thứ tự.'
          : body.action === 'topic'
            ? 'Đã thêm chủ đề.'
            : 'Đã lưu câu hỏi.',
      );
    } catch {
      warn('Không kết nối được máy chủ. Vui lòng thử lại.');
    } finally {
      lock(false);
    }
  }
  if (!data) return <main>{error || 'Đang tải FAQ…'}</main>;
  const { topics, rows } = data,
    visible = rows.filter((r) => r.status === 'published'),
    list = rows.filter(
      (r) =>
        (!topic || r.topic === topic) &&
        (!state || r.status === states[state]) &&
        (r.question + ' ' + r.answer)
          .toLowerCase()
          .includes(q.trim().toLowerCase()),
    );
  function move(id: string, target: string) {
    if (id && target && id !== target)
      void save({ action: 'move', id, target });
  }
  return (
    <main id="faq42">
      <div inert={busy}>
        <div className="split40">
          <div>
            <h1>Câu hỏi thường gặp</h1>
            <p>
              Quản lý câu trả lời và thứ tự hiển thị trong mục hỗ trợ học viên.
            </p>
          </div>
          <div className="actions40">
            <button className="bt40" onClick={() => open('preview')}>
              <PiEyeLight />
              Xem trước
            </button>
            <button className="primary40" onClick={() => open('edit')}>
              <PiPlusLight />
              Thêm câu hỏi
            </button>
          </div>
        </div>
        <div className="stats42">
          {labels.map((label, i) => {
            const Icon = [PiStackLight, PiCheckLight, PiPencilSimpleLineLight, PiPauseLight][i];
            return (
              <button
                key={label}
                className={state === i ? 'active' : ''}
                aria-pressed={state === i}
                style={tint(i)}
                onClick={() => filter(i)}
              >
                <span>
                  <i>
                    <Icon />
                  </i>
                  {label}
                </span>
                <b>{rows.filter((r) => !i || r.status === states[i]).length}</b>
              </button>
            );
          })}
        </div>
        <div className="grid42">
          <section className="box40">
            <div className="split40">
              <h2>Chủ đề</h2>
              <button
                className="icon40"
                title="Thêm chủ đề"
                onClick={() => open('topic')}
              >
                <PiPlusLight />
              </button>
            </div>
            <div id="cats42">
              {['', ...topics].map((t, i) => {
                const Icon =
                  [
                    PiSquaresFourLight,
                    PiUsersLight,
                    PiBookOpenLight,
                    PiReceiptLight,
                    PiClipboardTextLight,
                    PiCertificateLight,
                  ][i] ?? PiFolderLight;
                return (
                  <button
                    key={t}
                    style={tint(i)}
                    className={'cat42 ' + (topic === t ? 'active' : '')}
                    aria-pressed={topic === t}
                    onClick={() => choose(t)}
                  >
                    <i>
                      <Icon />
                    </i>
                    {t || 'Tất cả chủ đề'}
                    <strong>
                      {rows.filter((r) => !t || r.topic === t).length}
                    </strong>
                  </button>
                );
              })}
            </div>
          </section>
          <section className="box40">
            <div className="split40">
              <h2>
                Danh sách câu hỏi <span className="count40">{list.length}</span>
              </h2>
              <button className="plain40" onClick={reset}>
                Đặt lại bộ lọc
              </button>
            </div>
            <p className="hint40" role="status">
              {busy
                ? 'Đang lưu…'
                : error ||
                  msg ||
                  'Bấm vào câu hỏi để đọc câu trả lời. Kéo tay nắm để sắp xếp.'}
            </p>
            {!list.length && <p>Không có câu hỏi phù hợp.</p>}
            {list.map((r, i) => {
              const n = states.indexOf(r.status),
                active = opened === r.id,
                toggle = () => expand(active ? '' : r.id);
              return (
                <div
                  key={r.id}
                  className={'entry42 ' + (over === r.id ? 'drop40' : '')}
                  onDragOver={(e) => {
                    e.preventDefault();
                    hover(r.id);
                  }}
                  onDragLeave={() => hover('')}
                  onDrop={(e) => {
                    e.preventDefault();
                    hover('');
                    move(e.dataTransfer.getData('application/x-faq'), r.id);
                  }}
                >
                  <div className="qa42">
                    <span
                      className="handle40"
                      draggable
                      onDragStart={(e) =>
                        e.dataTransfer.setData('application/x-faq', r.id)
                      }
                      onDragEnd={() => hover('')}
                    >
                      <PiDotsSixVerticalLight />
                    </span>
                    <button
                      className="question42"
                      aria-expanded={active}
                      onClick={toggle}
                    >
                      {r.question}
                      <small>{r.topic}</small>
                    </button>
                    <span
                      className="badge40"
                      style={{
                        background: ['', '#dff8ee', '#fff0d7', '#edf1f3'][n],
                        color: ['', '#00765a', '#994d00', '#596973'][n],
                      }}
                    >
                      {labels[n]}
                    </span>
                    <button
                      className="icon40"
                      title="Chỉnh sửa"
                      onClick={() => open('edit', r)}
                    >
                      <PiPencilSimpleLineLight />
                    </button>
                    <button
                      className="icon40"
                      title="Xem câu trả lời"
                      onClick={toggle}
                    >
                      {active ? <PiCaretUpLight /> : <PiCaretDownLight />}
                    </button>
                    <span className="order42">
                      <button
                        className="icon40"
                        title="Lên"
                        disabled={!i}
                        onClick={() => move(r.id, list[i - 1].id)}
                      >
                        <PiArrowUpLight />
                      </button>
                      <button
                        className="icon40"
                        title="Xuống"
                        disabled={i === list.length - 1}
                        onClick={() => move(r.id, list[i + 1].id)}
                      >
                        <PiArrowDownLight />
                      </button>
                    </span>
                  </div>
                  {active && <div className="answer42">{r.answer}</div>}
                </div>
              );
            })}
          </section>
        </div>
      </div>
      <dialog
        id="pop40"
        ref={dialog}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => warn('')}
      >
        <div className="split40">
          <h2>
            {mode === 'topic'
              ? 'Thêm chủ đề'
              : mode === 'preview'
                ? 'Câu hỏi thường gặp'
                : row
                  ? 'Chỉnh sửa câu hỏi'
                  : 'Thêm câu hỏi'}
          </h2>
          <button
            className="icon40"
            disabled={busy}
            aria-label="Đóng"
            onClick={() => dialog.current?.close()}
          >
            <PiXLight />
          </button>
        </div>
        {mode === 'preview' ? (
          <Questions topics={topics} rows={visible} />
        ) : (
          <form
            key={mode + (row?.id ?? '')}
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget),
                get = (k: string) => String(form.get(k) ?? '').trim();
              const t = get('topic');
              if (
                !t ||
                (mode === 'edit' && (!get('question') || !get('answer')))
              )
                return warn('Hãy nhập đủ nội dung.');
              if (mode === 'topic') {
                if (topics.some((x) => x.toLowerCase() === t.toLowerCase()))
                  return warn('Chủ đề đã tồn tại.');
                void save({ action: 'topic', topic: t });
                return;
              }
              const status =
                ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)
                  ?.value || 'draft';
              if (
                row?.status === 'published' &&
                status !== 'published' &&
                !confirm(
                  'Câu hỏi sẽ không còn hiển thị cho học viên. Tiếp tục?',
                )
              )
                return;
              void save({
                action: 'save',
                topic: t,
                question: get('question'),
                answer: get('answer'),
                status,
                ...(row ? { id: row.id } : {}),
              });
            }}
          >
            <div className="fields40">
              {mode === 'topic' ? (
                <label>
                  Tên chủ đề
                  <input name="topic" required maxLength={35} />
                </label>
              ) : (
                <>
                  <label>
                    Chủ đề
                    <select
                      name="topic"
                      defaultValue={row?.topic || topic || topics[0]}
                    >
                      {topics.map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Câu hỏi
                    <input
                      name="question"
                      defaultValue={row?.question}
                      required
                      maxLength={180}
                    />
                  </label>
                  <label>
                    Câu trả lời
                    <textarea
                      name="answer"
                      rows={6}
                      defaultValue={row?.answer}
                      required
                      maxLength={5000}
                    />
                  </label>
                </>
              )}
            </div>
            <p role="alert">{error}</p>
            <div className="actions40" style={{ justifyContent: 'end' }}>
              {mode === 'topic' ? (
                <button disabled={busy} className="primary40">
                  Thêm chủ đề
                </button>
              ) : (
                <>
                  <button disabled={busy} className="mint40" value="draft">
                    Lưu nháp
                  </button>
                  {row?.status === 'published' && (
                    <button disabled={busy} className="plain40" value="hidden">
                      Ẩn câu hỏi
                    </button>
                  )}
                  <button
                    disabled={busy}
                    className="primary40"
                    value="published"
                  >
                    Xuất bản
                  </button>
                </>
              )}
            </div>
          </form>
        )}
      </dialog>
    </main>
  );
}
