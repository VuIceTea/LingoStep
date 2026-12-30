'use client';
import { useState, useEffect, type CSSProperties } from 'react';
import { Icon } from '../icons';
import { list as categories } from '../exam-types/client';
import {
  skills,
  kinds,
  levels,
  code,
  request,
  type List,
  type Row,
} from './client';
import { Badge, Dropdown } from './dropdown';
import Modal, { type Mode } from './modal';
import '../users/accounts.css';
import '../exam-types/types.css';
import './bank.css';
import Tools from './tools';
const empty = {
  search: '',
  examTypeId: '',
  skill: '',
  difficulty: '',
  kind: '',
};
const filters = ['examTypeId', 'skill', 'difficulty', 'kind'] as const;
export default function Bank() {
  const [exams, setExams] = useState<Awaited<ReturnType<typeof categories>>>(
      [],
    ),
    [data, set] = useState<List>({ data: [], total: 0, stats: {} }),
    [params, filter] = useState(empty),
    [page, jump] = useState(1),
    [selected, pick] = useState<Row[]>([]),
    [revision, reload] = useState(0),
    [busy, wait] = useState(true),
    [error, fail] = useState(''),
    [modal, open] = useState<{ mode: Mode; row?: Row }>(),
    [msg, notify] = useState('');
  useEffect(() => {
    const c = new AbortController();
    wait(true);
    const timer = setTimeout(async () => {
      try {
        const search = new URLSearchParams({ page: String(page) });
        for (const [k, v] of Object.entries(params))
          if (v.trim()) search.set(k, v.trim());
        if (!exams.length) {
          const available = await categories(c.signal);
          if (c.signal.aborted) return;
          if (available.length) {
            setExams(available);
            return;
          }
        }
        const r = await request<List>(undefined, '?' + search, c.signal);
        if (!c.signal.aborted) {
          set(r);
          fail('');
          if (page > 1 && !r.data.length)
            jump(Math.max(1, Math.ceil(r.total / 6)));
        }
      } catch (e) {
        if (!c.signal.aborted) fail((e as Error).message);
      } finally {
        if (!c.signal.aborted) wait(false);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [page, params, revision, exams.length]);
  useEffect(() => {
    const fn = (e: Event) => {
      jump(1);
      filter((x) => ({
        ...x,
        search: String((e as CustomEvent).detail).slice(0, 200),
      }));
    };
    window.addEventListener('admin-search', fn);
    return () => window.removeEventListener('admin-search', fn);
  }, []);
  useEffect(() => {
    if (!msg) return;
    const timer = setTimeout(() => notify(''), 3000);
    return () => clearTimeout(timer);
  }, [msg]);
  const all = Object.fromEntries(exams.map((x) => [x.id, x.code])),
    active = Object.fromEntries(
      exams.filter((x) => x.status === 'active').map((x) => [x.id, x.code]),
    );
  const ids = new Set(selected.map((r) => r.id)),
    n = data.total,
    last = Math.ceil(n / 6),
    start = (page - 1) * 6;
  function toggle(row: Row) {
    pick(
      ids.has(row.id)
        ? selected.filter((x) => x.id !== row.id)
        : [...selected, row],
    );
  }
  function reset() {
    filter(empty);
    jump(1);
  }
  function update(key: string, value: string) {
    jump(1);
    filter({ ...params, [key]: value });
  }
  return (
    <main id="directory14" className="types46 bank51">
      <div className="title">
        <div>
          <h1>Ngân hàng câu hỏi</h1>
          <p>Phân loại, tìm kiếm và tái sử dụng câu hỏi để tạo đề thi.</p>
        </div>
        <div className="row14">
          <button
            className="btn white"
            onClick={() => open({ mode: 'add' })}
            disabled={busy || !!error}
          >
            <Icon n="create" /> Thêm câu hỏi
          </button>
          <button className="btn solid" onClick={() => open({ mode: 'draft' })}>
            <Icon n="test" /> Tạo đề thi
            {selected.length ? ' (' + selected.length + ')' : ''}
          </button>
        </div>
      </div>
      <Tools
        exams={active}
        params={params}
        count={n}
        done={(n) => {
          reset();
          reload((v) => v + 1);
          notify('Đã thêm ' + n + ' câu hỏi vào ngân hàng.');
        }}
      />
      <section className="stats">
        {['', ...Object.keys(levels)].map((level, i) => (
          <button
            key={level}
            className="box"
            aria-pressed={params.difficulty === level}
            style={
              {
                '--c': ['#3976db', '#00876c', '#cf7900', '#d54255'][i],
                '--bg': ['#e6f1ff', '#ddf8ed', '#fff2db', '#ffeaee'][i],
              } as CSSProperties
            }
            onClick={() => update('difficulty', level)}
          >
            <div className="ico">
              <Icon n={(['layers', 'check', 'rise', 'award'] as const)[i]} />
            </div>
            <div>
              <small>{levels[level] || 'Tổng câu hỏi'}</small>
              <b>
                {error
                  ? '—'
                  : level
                    ? data.stats[level] || 0
                    : Object.values(data.stats).reduce((a, b) => a + b, 0)}
              </b>
            </div>
          </button>
        ))}
      </section>
      <section className="box directory bank">
        <div className="tabs">
          <h2>
            Danh sách câu hỏi <span>{n}</span>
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
              maxLength={200}
              value={params.search}
              placeholder="Tìm nội dung, mã câu hỏi…"
              onChange={(e) => update('search', e.target.value)}
            />
          </label>
          {filters.map((key, i) => (
            <Dropdown
              key={key}
              value={params[key]}
              change={(v) => update(key, v)}
              label={['Kỳ thi', 'Kỹ năng', 'Độ khó', 'Dạng câu'][i]}
              placeholder={
                [
                  'Tất cả kỳ thi',
                  'Tất cả kỹ năng',
                  'Mọi độ khó',
                  'Mọi dạng câu',
                ][i]
              }
              options={[all, skills, levels, kinds][i]}
              level={i === 2}
              icon={(['cap', 'book', 'rise', 'filter'] as const)[i]}
            />
          ))}
        </div>
        {!!selected.length && (
          <div className="tray51">
            Đã chọn {selected.length} câu hỏi
            <button onClick={() => pick([])}>Bỏ chọn</button>
            <button onClick={() => open({ mode: 'draft' })}>
              Xem danh sách →
            </button>
          </div>
        )}
        {error ? (
          <div className="empty">
            {error}{' '}
            <button onClick={() => reload(revision + 1)}>Thử lại</button>
          </div>
        ) : !n ? (
          <div className="empty">
            {busy ? 'Đang tải…' : 'Chưa có câu hỏi phù hợp.'}
          </div>
        ) : (
          <>
            <div className="line51 labels51">
              <input
                type="checkbox"
                aria-label="Chọn cả trang"
                checked={data.data.every((r) => ids.has(r.id))}
                onChange={(e) =>
                  pick(
                    e.target.checked
                      ? [
                          ...selected,
                          ...data.data.filter((r) => !ids.has(r.id)),
                        ]
                      : selected.filter(
                          (r) => !data.data.some((x) => x.id === r.id),
                        ),
                  )
                }
              />
              <b>Nội dung câu hỏi</b>
              <b>Kỳ thi</b>
              <b>Kỹ năng</b>
              <b>Độ khó</b>
              <b>Thao tác</b>
            </div>
            {data.data.map((row) => (
              <div
                key={row.id}
                className={'line51 ' + (ids.has(row.id) ? 'chosen51' : '')}
              >
                <input
                  type="checkbox"
                  aria-label={'Chọn ' + code(row.id)}
                  checked={ids.has(row.id)}
                  onChange={() => toggle(row)}
                />
                <button
                  className="q51"
                  onClick={() => open({ mode: 'detail', row })}
                >
                  <span className={'mark46 ' + row.skill}>
                    <Icon
                      n={
                        (
                          [
                            'headset',
                            'book',
                            'globe',
                            'mic',
                            'cap',
                            'award',
                          ] as const
                        )[Object.keys(skills).indexOf(row.skill)]
                      }
                    />
                  </span>
                  <div>
                    <b>{row.content.text}</b>
                    <small>
                      {code(row.id)}　·　{kinds[row.content.kind]}
                    </small>
                  </div>
                </button>
                <b className="code51">{row.exam_type.code}</b>
                <span>{skills[row.skill]}</span>
                <Badge value={row.difficulty} />
                <div className="actions51">
                  <button
                    title="Xem chi tiết"
                    onClick={() => open({ mode: 'detail', row })}
                  >
                    <Icon n="eye" />
                  </button>
                  <button
                    title="Chỉnh sửa"
                    onClick={() => open({ mode: 'edit', row })}
                  >
                    <Icon n="edit" />
                  </button>
                </div>
              </div>
            ))}
            <div className="pager">
              <div>
                Hiển thị {start + 1}–{Math.min(n, start + 6)} trong {n} câu hỏi
              </div>
              {last > 1 && (
                <div className="paging">
                  {[...new Set([1, page - 1, page, page + 1, last])]
                    .filter((x) => x >= 1 && x <= last)
                    .map((x) => (
                      <button
                        key={x}
                        className={x === page ? 'chosen' : ''}
                        onClick={() => jump(x)}
                      >
                        {x}
                      </button>
                    ))}
                </div>
              )}
            </div>
          </>
        )}
      </section>
      {modal && (
        <Modal
          {...modal}
          exams={active}
          selected={selected}
          toggle={toggle}
          reorder={pick}
          close={() => open(undefined)}
          saved={(row) => {
            pick(selected.map((x) => (x.id === row.id ? row : x)));
            if (modal.mode === 'add') reset();
            open(undefined);
            notify('Đã lưu ' + code(row.id));
            reload(revision + 1);
          }}
        />
      )}
      {msg && (
        <div id="toast" role="status">
          {msg}
        </div>
      )}
    </main>
  );
}
