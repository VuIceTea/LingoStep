'use client';
import { positionMenu } from '../menu-position';
import { useState, useEffect, type CSSProperties } from 'react';
import { Icon, type SymbolName } from '../icons';
import {
  labels,
  levels,
  img,
  list,
  request,
  download,
  norm,
  price,
  type Course,
  type Exam,
} from './client';
import CourseModal, { type Mode } from './modal';
import '../users/accounts.css';
import './courses.css';

export default function Courses() {
  const [data, set] = useState<Course[]>([]),
    [types, exams] = useState<Exam[]>([]),
    [error, fail] = useState(''),
    [busy, loading] = useState(true),
    [version, reload] = useState(0),
    [message, notify] = useState('');
  const [modal, show] = useState<{ mode: Mode; c?: Course }>(),
    [menu, pop] = useState(-1),
    [filters, choose] = useState(['', '', '']),
    [q, search] = useState(''),
    [page, jump] = useState(1),
    [sort, order] = useState(0);
  function query(value: string) {
    search(value);
    jump(1);
  }
  useEffect(() => {
    const fn = (e: Event) => query((e as CustomEvent<string>).detail);
    window.addEventListener('admin-search', fn);
    return () => window.removeEventListener('admin-search', fn);
  }, []);
  useEffect(() => {
    const ac = new AbortController();
    Promise.all([
      list(ac.signal),
      request<Exam[]>('types', undefined, undefined, undefined, ac.signal),
    ])
      .then(([rows, t]) => {
        if (!ac.signal.aborted) {
          set(rows);
          exams(t);
          fail('');
        }
      })
      .catch(() => {
        if (!ac.signal.aborted) fail('Không tải được danh sách khóa học.');
      })
      .finally(() => {
        if (!ac.signal.aborted) loading(false);
      });
    return () => ac.abort();
  }, [version]);
  useEffect(() => {
    if (message) {
      const t = setTimeout(() => notify(''), 3000);
      return () => clearTimeout(t);
    }
  }, [message]);
  function apply(i: number, v: string) {
    choose(filters.map((s, j) => (j === i ? v : s)));
    jump(1);
    pop(-1);
  }
  function reset() {
    choose(['', '', '']);
    query('');
    order(0);
  }
  const options: Record<string, string>[] = [
    Object.fromEntries(
      [...types, ...data.map((c) => c.exam_type)].map((t) => [t.id, t.code]),
    ),
    labels,
    { 1: levels[1], 2: levels[2], 3: levels[3] },
  ];
  const rows = data.filter(
    (c) =>
      norm([c.title, c.slug, c.exam_type.code, c.id].join(' ')).includes(
        norm(q.trim()),
      ) &&
      filters.every(
        (v, i) => !v || v === [c.exam_type.id, c.status, String(c.level)][i],
      ),
  );
  if (sort)
    rows.sort(
      (a, b) =>
        Math.sign(sort) *
        (Math.abs(sort) === 1
          ? a.title.localeCompare(b.title, 'vi')
          : Math.abs(sort) === 2
            ? (a.price ?? -1) - (b.price ?? -1)
            : a._count.enrollments - b._count.enrollments),
    );
  const last = Math.ceil(rows.length / 6),
    current = Math.min(page, last || 1),
    start = (current - 1) * 6;
  function heading(n: number, title: string) {
    return (
      <button
        className="sort"
        onClick={() => {
          order(sort === n ? -n : n);
          jump(1);
        }}
      >
        {title}
        <Icon n={sort === n ? 'up' : sort === -n ? 'down' : 'sort'} />
      </button>
    );
  }
  return (
    <main id="directory14" className="courses143">
      <div className="title">
        <div>
          <h1>Quản lý khóa học</h1>
          <p>
            Quản lý nội dung, học phí và trạng thái xuất bản trên LingoStep.
          </p>
        </div>
        <div className="row14">
          <button
            className="btn white"
            disabled={!rows.length || busy}
            onClick={() => download(rows)}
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
            Tạo khóa học
          </button>
        </div>
      </div>
      <section className="stats">
        {['', ...Object.keys(labels)].map((s, i) => (
          <button
            key={s}
            className="box"
            aria-pressed={filters[1] === s}
            style={
              {
                '--c': ['#00876c', '#366fda', '#d5810b', '#7657ca'][i],
                '--bg': ['#ddf8ed', '#e6f1ff', '#fff2db', '#efeaff'][i],
              } as CSSProperties
            }
            onClick={() => (s ? apply(1, s) : reset())}
          >
            <div className="ico">
              <Icon n={(['book', 'check', 'edit', 'archive'] as const)[i]} />
            </div>
            <div>
              <small>{options[1][s] || 'Tổng khóa học'}</small>
              <b>
                {busy || error
                  ? '—'
                  : s
                    ? data.filter((c) => c.status === s).length
                    : data.length}
              </b>
            </div>
          </button>
        ))}
      </section>
      <section className="box directory">
        <div className="tabs">
          <h2>
            Danh sách khóa học <span>{rows.length}</span>
          </h2>
          <button className="link" onClick={reset}>
            <Icon n="reset" />
            Đặt lại bộ lọc
          </button>
        </div>
        <div className="filters142">
          <label className="search">
            <Icon n="search" />
            <input
              type="search"
              placeholder="Tìm theo tên, danh mục hoặc mã khóa học…"
              value={q}
              onChange={(e) => query(e.target.value)}
            />
          </label>
          <div className="filterLeft">
            {options.map((o, i) => (
              <div
                key={i}
                className="menu14"
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) pop(-1);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') pop(-1);
                }}
              >
                <button
                  className={'mini ' + (filters[i] ? 'selected' : '')}
                  aria-expanded={menu === i}
                  onClick={() => pop(menu === i ? -1 : i)}
                >
                  <Icon n={(['cap', 'check', 'chart'] as SymbolName[])[i]} />
                  {o[filters[i]] || ['Danh mục', 'Trạng thái', 'Trình độ'][i]}
                  <Icon n="down" />
                </button>
                {menu === i && (
                  <div ref={positionMenu} className="pop">
                    {Object.entries({ '': 'Tất cả', ...o }).map(([k, t]) => (
                      <button
                        key={k}
                        className={filters[i] === k ? 'on' : ''}
                        onClick={() => apply(i, k)}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th>{heading(1, 'Khóa học')}</th>
              <th>Trình độ</th>
              <th>{heading(2, 'Học phí')}</th>
              <th>{heading(3, 'Học viên')}</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(start, start + 6).map((c) => (
              <tr key={c.id} onClick={() => show({ mode: 'view', c })}>
                <td>
                  <button className="person">
                    <img src={img(c.cover)} alt="" />
                    <div>
                      {c.title}
                      <small>
                        {c.exam_type.code} · {c._count.lessions} bài học
                      </small>
                    </div>
                  </button>
                </td>
                <td>
                  <b
                    className="lv"
                    style={{
                      color: ['#60766e', '#008366', '#a15c00', '#ce353c'][
                        c.level || 0
                      ],
                    }}
                  >
                    <span>
                      {[1, 2, 3].map((n) => (
                        <i
                          key={n}
                          style={{
                            height: 3 + n * 4,
                            opacity: n <= (c.level || 0) ? 1 : 0.18,
                          }}
                        />
                      ))}
                    </span>
                    {levels[c.level || 0]}
                  </b>
                </td>
                <td>
                  <b
                    style={{
                      color: c.price ? '#d73939' : '#008366',
                      fontWeight: 800,
                    }}
                  >
                    {price(c.price)}
                  </b>
                </td>
                <td>{c._count.enrollments.toLocaleString('vi-VN')}</td>
                <td>
                  <span
                    className={
                      'status s' + Object.keys(labels).indexOf(c.status)
                    }
                  >
                    {labels[c.status]}
                  </span>
                </td>
                <td>
                  <div className="ops">
                    <button title="Quản lý nội dung" aria-label="Quản lý nội dung" onClick={e=>{e.stopPropagation();location.assign('/admin/courses/'+c.id+'/lessons')}}><Icon n="book"/></button>
                    {(['view', 'edit', 'state'] as const).map((mode, i) => (
                      <button
                        key={mode}
                        title={
                          ['Xem chi tiết', 'Chỉnh sửa', 'Đổi trạng thái'][i]
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          show({ mode, c });
                        }}
                      >
                        <Icon n={(['eye', 'edit', 'more'] as const)[i]} />
                      </button>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {busy || error || !rows.length ? (
          <div className="empty">
            {busy ? 'Đang tải…' : error || 'Không có khóa học phù hợp.'}
            {error && (
              <button className="link" onClick={() => reload((v) => v + 1)}>
                Thử lại
              </button>
            )}
          </div>
        ) : (
          <div className="pager">
            Hiển thị {start + 1}–{Math.min(rows.length, start + 6)} trong{' '}
            {rows.length} khóa học
            <div className="paging">
              <button
                disabled={current === 1}
                onClick={() => jump(current - 1)}
              >
                <Icon n="prev" />
              </button>
              {Array.from({ length: last }, (_, i) => i + 1)
                .filter(
                  (n) => n === 1 || n === last || Math.abs(n - current) <= 1,
                )
                .map((n) => (
                  <button
                    key={n}
                    className={current === n ? 'chosen' : ''}
                    onClick={() => jump(n)}
                  >
                    {n}
                  </button>
                ))}
              <button
                disabled={current === last}
                onClick={() => jump(current + 1)}
              >
                <Icon n="next" />
              </button>
            </div>
          </div>
        )}
      </section>
      {modal && (
        <CourseModal
          {...modal}
          types={types}
          close={() => show(undefined)}
          saved={() => {
            if (!modal.c) reset();
            show(undefined);
            loading(true);
            reload((v) => v + 1);
            notify('Đã lưu khóa học.');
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
