import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Icon } from '../icons';
import { color, date, save, states, type Exam } from './client';
import type { Exam as Category } from '../exam-types/client';
import { norm } from '../courses/client';
export type Mode = 'create' | 'detail' | 'edit' | 'status' | 'stats';
export function Mark({ code }: { code: string }) {
  const [n, c, t] = color(code);
  return (
    <span className="mark46" style={{ color: c, background: t }}>
      <Icon n={n} />
    </span>
  );
}
export function Pill({ row }: { row: Exam }) {
  return (
    <span className={'status ' + (row.status === 'active' ? 's0' : 'off')}>
      {states[row.status]}
    </span>
  );
}
export function Switch({
  active,
  click,
  label,
}: {
  active: boolean;
  click: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      className="toggle"
      role="switch"
      aria-checked={active}
      aria-label={label}
      title={label}
      onClick={click}
    >
      <i />
    </button>
  );
}
export default function Modal({
  mode,
  row,
  data,
  groups,
  close,
  done,
}: {
  mode: Mode;
  row?: Exam;
  data: Exam[];
  groups: Category[];
  close: () => void;
  done: (msg: string, reset: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [tab, open] = useState(mode),
    [category, setCategory] = useState(
      row?.exam_type.id || groups.find((g) => g.status === 'active')?.id || '',
    ),
    [title, setTitle] = useState(row?.title || ''),
    [custom, setSlug] = useState(row?.slug),
    [busy, wait] = useState(false),
    [error, fail] = useState('');
  const slug =
    custom ??
    norm((groups.find((g) => g.id === category)?.code || '') + ' ' + title)
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 200)
      .replace(/^-|-$/g, '');
  const active = row?.status === 'active',
    action = active ? 'Lưu trữ' : 'Khôi phục';
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (tab !== 'status' && (!category || !title.trim() || !slug))
      return fail('Hãy nhập đủ thông tin đề thi.');
    wait(true);
    fail('');
    try {
      if (tab === 'status' && row) {
        await save(active ? 'archive' : 'restore', {}, row.id);
        done('Đã ' + action.toLowerCase() + ' đề thi.', false);
      } else {
        await save(
          row ? 'edit' : 'create',
          {
            title: title.trim(),
            slug,
            ...(row ? {} : { examTypeId: category }),
          },
          row?.id,
        );
        done(row ? 'Đã cập nhật đề thi.' : 'Đã tạo đề thi.', true);
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const top = Math.max(1, ...data.map((d) => d.question_count));
  return (
    <dialog
      ref={dialog}
      id="dialog"
      aria-labelledby="typeTitle"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="row14">
        <h2 id="typeTitle">
          {
            {
              create: 'Tạo đề thi',
              edit: 'Chỉnh sửa đề thi',
              status: action + ' đề thi?',
              detail: 'Chi tiết đề thi',
              stats: 'Số câu hỏi theo đề thi',
            }[tab]
          }
        </h2>
        <button disabled={busy} aria-label="Đóng" onClick={close}>
          <Icon n="close" />
        </button>
      </div>
      {row && (tab === 'detail' || tab === 'status') && (
        <div className="intro46">
          <Mark code={row.code} />
          <div>
            <b>{row.title}</b>
            <small>{row.code}</small>
          </div>
        </div>
      )}
      {tab === 'stats' ? (
        [...data]
          .sort((a, b) => b.question_count - a.question_count)
          .map((d) => (
            <div className="pair" key={d.id}>
              <b style={{ width: '36%' }}>
                {d.code} · {d.title}
              </b>
              <div className="bar46">
                <i
                  style={{
                    width: (d.question_count / top) * 100 + '%',
                    background: color(d.code)[1],
                  }}
                />
              </div>
              <b>{d.question_count}</b>
            </div>
          ))
      ) : tab === 'detail' && row ? (
        <>
          <div className="pair">
            <span>Trạng thái</span>
            <Pill row={row} />
          </div>
          {[
            ['Slug', row.slug],
            ['Phiên bản mới nhất', row.version_no ?? 'Chưa có'],
            ['Số phần', row.section_count],
            ['Câu hỏi', row.question_count],
            ['Ngày tạo', date(row.created_at)],
            ['Cập nhật lần cuối', date(row.updated_at)],
          ].map(([k, v]) => (
            <div className="pair" key={k}>
              <span>{k}</span>
              <b>{v}</b>
            </div>
          ))}
          <div className="actions46">
            <button
              className="btn white"
              onClick={() => location.assign('/admin/tests/' + row.id)}
            >
              <Icon n="layers" /> Cấu trúc đề
            </button>
            <button
              className={'btn ' + (active ? 'warn46' : 'white')}
              onClick={() => open('status')}
            >
              {action}
            </button>
            <button
              disabled={!active}
              className="btn solid"
              onClick={() => open('edit')}
            >
              <Icon n="edit" /> Chỉnh sửa
            </button>
          </div>
        </>
      ) : (
        <form className="form" onSubmit={submit}>
          {tab === 'status' && row ? (
            <p>
              {active
                ? 'Đề sẽ chuyển sang mục đã lưu trữ. Nội dung và lịch sử làm bài vẫn được giữ lại.'
                : 'Đề sẽ trở lại danh sách đang sử dụng.'}
            </p>
          ) : (
            <>
              <label htmlFor="exam47">Danh mục kỳ thi</label>
              <select
                id="exam47"
                required
                disabled={busy || !!row}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {!category && (
                  <option value="">Chưa có kỳ thi đang hoạt động</option>
                )}
                {groups
                  .filter((g) => g.status === 'active' || g.id === category)
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.code} · {g.name}
                    </option>
                  ))}
              </select>
              <label htmlFor="title47">Tên đề thi</label>
              <input
                required
                id="title47"
                disabled={busy}
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ví dụ: Listening & Reading 03"
              />
              <label htmlFor="slug47">Đường dẫn (slug)</label>
              <input
                disabled={busy}
                id="slug47"
                required
                minLength={3}
                maxLength={200}
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase())}
              />
              <small>
                Chỉ dùng chữ thường không dấu, số và dấu gạch ngang.
              </small>
            </>
          )}
          {error && (
            <p role="alert" className="error46">
              {error}
            </p>
          )}
          <div className="actions46">
            <button
              type="button"
              className="btn white"
              disabled={busy}
              onClick={close}
            >
              Hủy
            </button>
            <button
              disabled={busy}
              className={
                'btn ' + (tab === 'status' && active ? 'warn46' : 'solid')
              }
            >
              {busy ? (
                'Đang lưu…'
              ) : tab === 'status' ? (
                action
              ) : (
                <>
                  <Icon n={row ? 'check' : 'create'} />
                  {row ? 'Lưu thay đổi' : 'Tạo đề thi'}
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
