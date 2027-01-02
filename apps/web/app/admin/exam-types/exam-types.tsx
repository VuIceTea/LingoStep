'use client';
import { positionMenu } from '../menu-position';
import { useState, useEffect, type CSSProperties } from 'react';
import { Icon } from '../icons';
import { norm } from '../courses/client';
import { states, list, csv, date, type Exam } from './client';
import Modal, { type Mode, Mark, Pill, Switch } from './modal';
import '../users/accounts.css';
import './types.css';

const filters = ['Tất cả trạng thái', states.active, states.inactive],
  sorts = [
    'Mới cập nhật',
    'Cũ nhất',
    'Tên A – Z',
    'Tên Z – A',
    'Khóa học giảm dần',
    'Khóa học tăng dần',
    'Đề thi giảm dần',
    'Đề thi tăng dần',
  ];
function Menu({
  options,
  value,
  change,
  sort = false,
}: {
  options: string[];
  value: number;
  change: (n: number) => void;
  sort?: boolean;
}) {
  const [open, toggle] = useState(false);
  return (
    <div
      className="menu14"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) toggle(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') toggle(false);
      }}
    >
      <button
        className={'mini ' + (value ? 'selected' : '')}
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <Icon n={sort ? 'sort' : 'filter'} />
        {options[value]}
        <Icon n="down" />
      </button>
      {open && (
        <div ref={positionMenu} className="pop">
          {options.map((s, i) => (
            <button
              key={s}
              className={value === i ? 'on' : ''}
              onClick={() => {
                change(i);
                toggle(false);
              }}
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export default function ExamTypes() {
  const [data, set] = useState<Exam[]>([]),
    [error, fail] = useState(''),
    [busy, load] = useState(true),
    [revision, reload] = useState(0),
    [message, notify] = useState('');
  const [state, filter] = useState(0),
    [order, sort] = useState(0),
    [page, jump] = useState(1),
    [q, search] = useState(''),
    [modal, show] = useState<{ mode: Mode; row?: Exam }>();
  useEffect(() => {
    const c = new AbortController();
    list(c.signal)
      .then((rows) => {
        if (!c.signal.aborted) {
          set(rows);
          fail('');
        }
      })
      .catch(() => {
        if (!c.signal.aborted) fail('Không tải được danh mục kỳ thi.');
      })
      .finally(() => {
        if (!c.signal.aborted) load(false);
      });
    return () => c.abort();
  }, [revision]);
  useEffect(() => {
    const fn = (e: Event) => {
      search((e as CustomEvent<string>).detail);
      jump(1);
    };
    window.addEventListener('admin-search', fn);
    return () => window.removeEventListener('admin-search', fn);
  }, []);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => notify(''), 3200);
    return () => clearTimeout(timer);
  }, [message]);
  function reset(i = 0) {
    filter(i);
    sort(0);
    jump(1);
    search('');
  }
  function heading(text: string, i: number) {
    return (
      <button
        className="sort"
        onClick={() => {
          sort(order === i ? i + 1 : i);
          jump(1);
        }}
      >
        {text}
        <Icon n="sort" />
      </button>
    );
  }
  const rows = data
    .filter(
      (r) =>
        (!state || (state === 1) === (r.status === 'active')) &&
        norm(r.code + ' ' + r.name).includes(norm(q.trim())),
    )
    .sort((a, b) => {
      const diff =
        order < 2
          ? Date.parse(b.updated_at) - Date.parse(a.updated_at)
          : order < 4
            ? a.name.localeCompare(b.name, 'vi')
            : order < 6
              ? b._count.courses - a._count.courses
              : b._count.tests - a._count.tests;
      return diff * (order % 2 ? -1 : 1);
    });
  const active = data.filter((r) => r.status === 'active').length,
    n = rows.length,
    last = Math.ceil(n / 6),
    current = Math.min(page, last || 1),
    start = (current - 1) * 6;
  function retry() {
    load(true);
    reload((v) => v + 1);
  }
  return (
    <main id="directory14" className="types46">
      <div className="title">
        <div>
          <h1>Danh mục kỳ thi</h1>
          <p>Quản lý các loại kỳ thi và trạng thái hiển thị trên LingoStep.</p>
        </div>
        <div className="row14">
          <button
            className="btn white"
            onClick={() => csv(rows)}
            disabled={busy || !n || !!error}
          >
            <Icon n="download" />
            Xuất CSV
          </button>
          <button
            className="btn solid"
            disabled={busy || !!error}
            onClick={() => show({ mode: 'create' })}
          >
            <Icon n="create" />
            Thêm danh mục
          </button>
        </div>
      </div>
      <section className="stats">
        {[
          'Tổng danh mục',
          'Đang hoạt động',
          'Tạm ngưng',
          'Đề thi liên kết',
        ].map((s, i) => (
          <button
            className="box"
            key={s}
            aria-pressed={i === state}
            disabled={busy || !!error}
            onClick={() => (i === 3 ? show({ mode: 'stats' }) : reset(i))}
            style={
              {
                '--c': ['#00876c', '#366fda', '#d5810b', '#7850d0'][i],
                '--bg': ['#ddf8ed', '#e6f1ff', '#fff2db', '#efeaff'][i],
              } as CSSProperties
            }
          >
            <div className="ico">
              <Icon n={(['layers', 'check', 'pause', 'test'] as const)[i]} />
            </div>
            <div>
              <small>{s}</small>
              <b>
                {busy || error
                  ? '—'
                  : [
                      data.length,
                      active,
                      data.length - active,
                      data.reduce((v, d) => v + d._count.tests, 0),
                    ][i]}
              </b>
            </div>
          </button>
        ))}
      </section>
      <section className="box directory" aria-busy={busy}>
        <div className="tabs">
          <h2>
            Danh sách kỳ thi <span>{n}</span>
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
              type="search"
              aria-label="Tìm danh mục"
              placeholder="Tìm theo tên hoặc mã kỳ thi…"
              value={q}
              onChange={(e) => {
                search(e.target.value);
                jump(1);
              }}
            />
          </label>
          <div className="filterLeft">
            <Menu
              value={state}
              options={filters}
              change={(i) => {
                filter(i);
                jump(1);
              }}
            />
            <Menu
              value={order}
              options={sorts}
              sort
              change={(i) => {
                sort(i);
                jump(1);
              }}
            />
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th>{heading('Kỳ thi', 2)}</th>
              <th>{heading('Khóa học', 4)}</th>
              <th>{heading('Đề thi', 6)}</th>
              <th>Trạng thái</th>
              <th>{heading('Cập nhật', 0)}</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {!busy &&
              !error &&
              rows.slice(start, start + 6).map((row) => (
                <tr key={row.id} onClick={() => show({ mode: 'detail', row })}>
                  <td>
                    <button className="person">
                      <Mark code={row.code} />
                      <div>
                        {row.name}
                        <small>{row.code}</small>
                      </div>
                    </button>
                  </td>
                  <td>
                    <span className="metric46">
                      <Icon n="book" />
                      {row._count.courses}
                    </span>
                  </td>
                  <td>
                    <span className="metric46">
                      <Icon n="test" />
                      {row._count.tests}
                    </span>
                  </td>
                  <td>
                    <Pill row={row} />
                  </td>
                  <td>{date(row.updated_at)}</td>
                  <td>
                    <div className="ops" onClick={(e) => e.stopPropagation()}>
                      <button
                        title="Xem chi tiết"
                        onClick={() => show({ mode: 'detail', row })}
                      >
                        <Icon n="eye" />
                      </button>
                      <button
                        title="Chỉnh sửa"
                        onClick={() => show({ mode: 'edit', row })}
                      >
                        <Icon n="edit" />
                      </button>
                      <Switch
                        active={row.status === 'active'}
                        label={
                          (row.status === 'active'
                            ? 'Tạm ngưng '
                            : 'Kích hoạt ') + row.code
                        }
                        click={() => show({ mode: 'status', row })}
                      />
                    </div>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
        {busy || error || !n ? (
          <div className="empty">
            {busy ? 'Đang tải…' : error || 'Không tìm thấy kỳ thi phù hợp.'}{' '}
            {!busy && (
              <button
                className="link"
                onClick={() => (error ? retry() : reset())}
              >
                {error ? 'Thử lại' : 'Xóa bộ lọc'}
              </button>
            )}
          </div>
        ) : (
          <div className="pager">
            <div>
              Hiển thị {start + 1}–{Math.min(start + 6, n)} trong {n} danh mục
            </div>
            {last > 1 && (
              <div className="paging">
                <button
                  aria-label="Trang trước"
                  disabled={current === 1}
                  onClick={() => jump(current - 1)}
                >
                  <Icon n="prev" />
                </button>
                {Array.from({ length: last }, (_, i) => i + 1)
                  .filter(
                    (i) => i === 1 || i === last || Math.abs(current - i) < 2,
                  )
                  .map((i) => (
                    <button
                      key={i}
                      className={i === current ? 'chosen' : ''}
                      onClick={() => jump(i)}
                    >
                      {i}
                    </button>
                  ))}
                <button
                  aria-label="Trang sau"
                  disabled={current === last}
                  onClick={() => jump(current + 1)}
                >
                  <Icon n="next" />
                </button>
              </div>
            )}
          </div>
        )}
      </section>
      {modal && (
        <Modal
          {...modal}
          data={data}
          close={() => show(undefined)}
          done={(msg, clear) => {
            show(undefined);
            if (clear) reset();
            notify(msg);
            retry();
          }}
        />
      )}
      {message && (
        <div id="toast" role="status">
          {message}
        </div>
      )}
    </main>
  );
}
