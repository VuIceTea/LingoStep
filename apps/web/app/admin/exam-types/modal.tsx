import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Icon } from '../icons';
import { color, date, save, states, type Exam } from './client';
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
  close,
  done,
}: {
  mode: Mode;
  row?: Exam;
  data: Exam[];
  close: () => void;
  done: (msg: string, reset: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [tab, open] = useState(mode),
    [enabled, toggle] = useState(true),
    [busy, wait] = useState(false),
    [error, fail] = useState('');
  const active = row?.status === 'active',
    action = active ? 'Tạm ngưng' : 'Kích hoạt';
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget),
      code = String(f.get('code')).trim().toUpperCase(),
      name = String(f.get('name')).trim();
    if (tab !== 'status') {
      if (!/^[A-Z0-9]+(?:[-_][A-Z0-9]+)*$/.test(code) || !name)
        return fail('Kiểm tra lại mã và tên kỳ thi.');
      if (data.some((d) => d.id !== row?.id && d.code === code))
        return fail('Mã kỳ thi đã tồn tại.');
    }
    wait(true);
    fail('');
    try {
      if (tab === 'status' && row) {
        await save(
          'status',
          { status: active ? 'inactive' : 'active' },
          row.id,
        );
        done('Đã ' + action.toLowerCase() + ' ' + row.code + '.', false);
      } else if (row) {
        await save('edit', { name, code }, row.id);
        done('Đã cập nhật ' + code + '.', true);
      } else {
        await save('create', {
          code,
          name,
          status: enabled ? 'active' : 'inactive',
        });
        done('Đã thêm danh mục ' + code + '.', true);
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const top = Math.max(1, ...data.map((d) => d._count.tests));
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
              create: 'Thêm danh mục',
              edit: 'Chỉnh sửa danh mục',
              status: action + ' danh mục?',
              detail: 'Chi tiết danh mục',
              stats: 'Phân bổ đề thi',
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
            <b>{row.name}</b>
            <small>{row.code}</small>
          </div>
        </div>
      )}
      {tab === 'stats' ? (
        [...data]
          .sort((a, b) => b._count.tests - a._count.tests)
          .map((d) => (
            <div className="pair" key={d.id}>
              <b style={{ width: '36%' }}>{d.code}</b>
              <div className="bar46">
                <i
                  style={{
                    width: (d._count.tests / top) * 100 + '%',
                    background: color(d.code)[1],
                  }}
                />
              </div>
              <b>{d._count.tests}</b>
            </div>
          ))
      ) : tab === 'detail' && row ? (
        <>
          <div className="pair">
            <span>Trạng thái</span>
            <Pill row={row} />
          </div>
          {[
            ['Khóa học liên kết', row._count.courses],
            ['Đề thi liên kết', row._count.tests],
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
              className={'btn ' + (active ? 'warn46' : 'white')}
              onClick={() => open('status')}
            >
              {action}
            </button>
            <button className="btn solid" onClick={() => open('edit')}>
              <Icon n="edit" /> Chỉnh sửa
            </button>
          </div>
        </>
      ) : (
        <form className="form" onSubmit={submit}>
          {tab === 'status' && row ? (
            <p>
              {active
                ? 'Danh mục sẽ được ẩn khỏi danh sách kỳ thi đang hoạt động. ' +
                  row._count.courses +
                  ' khóa học và ' +
                  row._count.tests +
                  ' đề thi đã liên kết vẫn được giữ lại.'
                : 'Danh mục sẽ xuất hiện trở lại trong danh sách kỳ thi đang hoạt động.'}
            </p>
          ) : (
            <>
              <label htmlFor="code46">Mã kỳ thi</label>
              <input
                disabled={busy}
                name="code"
                id="code46"
                required
                maxLength={32}
                defaultValue={row?.code}
                placeholder="Ví dụ: TOEIC"
                style={{ textTransform: 'uppercase' }}
              />
              <small>
                Dùng chữ cái A–Z và số. Có thể phân cách bằng dấu - hoặc _.
              </small>
              <label htmlFor="name46">Tên kỳ thi</label>
              <input
                disabled={busy}
                id="name46"
                name="name"
                required
                maxLength={150}
                defaultValue={row?.name}
                placeholder="Ví dụ: TOEIC Listening & Reading"
              />
              {!row && (
                <div className="pair">
                  <b>Kích hoạt ngay</b>
                  <Switch
                    label="Kích hoạt ngay"
                    active={enabled}
                    click={() => {
                      if (!busy) toggle(!enabled);
                    }}
                  />
                </div>
              )}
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
                  {row ? 'Lưu thay đổi' : 'Thêm danh mục'}
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
