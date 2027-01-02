'use client';
import { positionMenu } from '../menu-position';
import { useState, useEffect, type CSSProperties } from 'react';
import { Icon } from '../icons';
import { norm } from '../courses/client';
import { states, list, csv, date, type Exam } from './client';
import Modal, { type Mode, Mark, Pill, Switch } from './modal';
import '../users/accounts.css';
import '../exam-types/types.css';
import './tests.css';
import ExcelImport from './excel-import';
import {
  list as categories,
  type Exam as Category,
} from '../exam-types/client';

const filters = ['Tất cả trạng thái', states.active, states.inactive],
  sorts = [
    'Mới cập nhật',
    'Cũ nhất',
    'Tên A – Z',
    'Tên Z – A',
    'Số phần giảm dần',
    'Số phần tăng dần',
    'Câu hỏi giảm dần',
    'Câu hỏi tăng dần',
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
export default function Tests() {
  const [groups, setGroups] = useState<Category[]>([]),
    [group, choose] = useState('');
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
      .then(async (rows) => [rows, await categories(c.signal)] as const)
      .then(([rows, cats]) => {
        if (!c.signal.aborted) {
          set(rows);
          setGroups(cats);
          fail('');
        }
      })
      .catch(() => {
        if (!c.signal.aborted) fail('Không tải được đề thi.');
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
    choose('');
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
        (!group || r.exam_type.id === group) &&
        (!state || (state === 1) === (r.status === 'active')) &&
        norm(r.code + ' ' + r.title).includes(norm(q.trim())),
    )
    .sort((a, b) => {
      const diff =
        order < 2
          ? Date.parse(b.updated_at) - Date.parse(a.updated_at)
          : order < 4
            ? a.title.localeCompare(b.title, 'vi')
            : order < 6
              ? b.section_count - a.section_count
              : b.question_count - a.question_count;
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
    <main id="directory14" data-tests="true" className="types46">
      <div className="title">
        <div>
          <h1>Quản lý đề thi</h1>
          <p>Tạo, phân loại và quản lý nội dung đề thi trên LingoStep.</p>
        </div>
        <div className="row14">
          <ExcelImport
            done={(count) => {
              reset();
              notify('Đã nhập ' + count + ' đề thi dưới dạng bản nháp.');
              retry();
            }}
          />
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
            Tạo đề thi
          </button>
        </div>
      </div>
      <section className="stats">
        {['Tổng đề thi', 'Đang sử dụng', 'Lưu trữ', 'Tổng câu hỏi'].map(
          (s, i) => (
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
                        data.reduce((v, d) => v + d.question_count, 0),
                      ][i]}
                </b>
              </div>
            </button>
          ),
        )}
      </section>
      <section className="box directory" aria-busy={busy}>
        <div className="tabs">
          <h2>
            Danh sách đề thi <span>{n}</span>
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
              aria-label="Tìm đề thi"
              placeholder="Tìm theo tên đề hoặc kỳ thi…"
              value={q}
              onChange={(e) => {
                search(e.target.value);
                jump(1);
              }}
            />
          </label>
          <div className="filterLeft">
            <Menu
              options={['Tất cả kỳ thi', ...groups.map((g) => g.code)]}
              value={groups.findIndex((g) => g.id === group) + 1}
              change={(i) => {
                choose(groups[i - 1]?.id || '');
                jump(1);
              }}
            />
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
              <th>{heading('Tên đề thi', 2)}</th>
              <th>{heading('Số phần', 4)}</th>
              <th>{heading('Câu hỏi', 6)}</th>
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
                        {row.title}
                        <small>{row.code}</small>
                      </div>
                    </button>
                  </td>
                  <td>
                    <span className="metric46">
                      <Icon n="book" />
                      {row.section_count}
                    </span>
                  </td>
                  <td>
                    <span className="metric46">
                      <Icon n="test" />
                      {row.question_count}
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
                        aria-label="Xem chi tiết"
                        onClick={() => show({ mode: 'detail', row })}
                      >
                        <Icon n="eye" />
                      </button>
                      <button
                        title="Cấu trúc đề thi"
                        onClick={() =>
                          location.assign('/admin/tests/' + row.id)
                        }
                      >
                        <Icon n="layers" />
                      </button>
                      <button
                        disabled={!!row.archived_at}
                        title={
                          row.archived_at
                            ? 'Khôi phục trước khi sửa'
                            : 'Chỉnh sửa'
                        }
                        onClick={() => show({ mode: 'edit', row })}
                      >
                        <Icon n="edit" />
                      </button>
                      <Switch
                        active={row.status === 'active'}
                        label={
                          (row.status === 'active'
                            ? 'Lưu trữ '
                            : 'Khôi phục ') + row.title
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
            {busy ? 'Đang tải…' : error || 'Không tìm thấy đề thi phù hợp.'}{' '}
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
              Hiển thị {start + 1}–{Math.min(start + 6, n)} trong {n} đề thi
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
          groups={groups}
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
