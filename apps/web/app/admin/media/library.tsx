'use client';
import { positionMenu } from '../menu-position';
import { useState, useEffect, type CSSProperties } from 'react';
import { Icon, type SymbolName } from '../icons';
import { norm } from '../courses/client';
import {
  type Asset,
  assets,
  names,
  kinds,
  symbols,
  title,
  used,
  size,
  date,
} from './client';
import MediaModal, { type Mode } from './modal';
import './media.css';
import { Artwork, artClass } from './art';
function Menu({
  options,
  n,
  value,
  set,
}: {
  options: string[];
  n: SymbolName;
  value: number;
  set: (i: number) => void;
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
        className="mini"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <Icon n={n} />
        {options[value]}
        <Icon n="down" />
      </button>
      {open && (
        <div ref={positionMenu} className="pop">
          {options.map((s, i) => (
            <button
              key={s}
              className={i === value ? 'on' : ''}
              onClick={() => {
                set(i);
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
export default function Library() {
  const [data, set] = useState<Asset[]>([]),
    [error, fail] = useState(''),
    [busy, load] = useState(true),
    [version, reload] = useState(0),
    [message, notify] = useState('');
  const [kind, tab] = useState(-1),
    [usage, filter] = useState(0),
    [sort, order] = useState(0),
    [q, search] = useState(''),
    [page, jump] = useState(1),
    [list, layout] = useState(false),
    [chosen, select] = useState<string[]>([]),
    [modal, show] = useState<{ mode: Mode; files: Asset[] }>();
  useEffect(() => {
    const c = new AbortController();
    assets(c.signal)
      .then((rows) => {
        set(rows);
        fail('');
      })
      .catch((e) => {
        if (!c.signal.aborted) fail(e.message);
      })
      .finally(() => {
        if (!c.signal.aborted) load(false);
      });
    return () => c.abort();
  }, [version]);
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
    const timer = setTimeout(() => notify(''), 3400);
    return () => clearTimeout(timer);
  }, [message]);
  function reset(v = 0) {
    search('');
    tab(-1);
    filter(v);
    order(0);
    jump(1);
  }
  function open(mode: Mode, files: Asset[] = []) {
    show({ mode, files });
  }
  const rows = data.filter(
    (a) =>
      (kind === -1 || a.kind === kinds[kind]) &&
      (!usage || !!used(a) === (usage === 1)) &&
      norm(title(a)).includes(norm(q.trim())),
  );
  if (sort === 1) rows.reverse();
  if (sort > 1)
    rows.sort((a, b) =>
      sort === 4
        ? b.size_bytes - a.size_bytes
        : (sort === 2 ? 1 : -1) * title(a).localeCompare(title(b), 'vi'),
    );
  const last = Math.ceil(rows.length / 8),
    p = Math.min(page, last || 1),
    start = (p - 1) * 8,
    selected = data.filter((a) => chosen.includes(a.id)),
    active = data.filter(used).length;
  return (
    <main id="lib">
      <div className="title">
        <div>
          <h1>Thư viện media</h1>
          <p>Quản lý và tái sử dụng học liệu trên LingoStep.</p>
        </div>
        <div className="row14">
          <button className="btn solid" onClick={() => open('upload')}>
            <Icon n="upload" />
            Tải tệp lên
          </button>
        </div>
      </div>
      <section className="stats">
        {['Tổng số tệp', 'Đang sử dụng', 'Chưa sử dụng', 'Dung lượng'].map(
          (s, i) => (
            <button
              key={s}
              className="box"
              style={
                {
                  '--c': ['#00876c', '#366fda', '#d5810b', '#7850d0'][i],
                  '--bg': ['#ddf8ed', '#e6f1ff', '#fff2db', '#efeaff'][i],
                } as CSSProperties
              }
              aria-pressed={i === usage && kind < 0}
              onClick={() => (i === 3 ? open('storage', data) : reset(i))}
            >
              <div className="ico">
                <Icon n={(['folder', 'check', 'time', 'disk'] as const)[i]} />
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
                        size(data.reduce((t, a) => t + a.size_bytes, 0)),
                      ][i]}
                </b>
              </div>
            </button>
          ),
        )}
      </section>
      <section className="box tools">
        <div className="toolrow">
          <div className="tablist">
            {['Tất cả', ...Object.values(names)].map((s, i) => (
              <button
                key={s}
                className={kind === i - 1 ? 'on' : ''}
                onClick={() => {
                  tab(i - 1);
                  jump(1);
                }}
              >
                {i > 0 && <Icon n={symbols[kinds[i - 1]]} />}
                {s}
              </button>
            ))}
          </div>
          <div className="switcher">
            {(['grid', 'list'] as const).map((v, i) => (
              <button
                key={v}
                className={list === !!i ? 'on' : ''}
                title={i ? 'Dạng danh sách' : 'Dạng lưới'}
                onClick={() => layout(!!i)}
              >
                <Icon n={v} />
              </button>
            ))}
          </div>
        </div>
        <div className="toolrow">
          <label className="search">
            <Icon n="search" />
            <input
              type="search"
              value={q}
              placeholder="Tìm kiếm theo tên tệp…"
              onChange={(e) => {
                search(e.target.value);
                jump(1);
              }}
            />
          </label>
          <div className="toolgroup">
            <Menu
              n="filter"
              value={usage}
              set={(i) => {
                filter(i);
                jump(1);
              }}
              options={['Mọi trạng thái', 'Đang sử dụng', 'Chưa sử dụng']}
            />
            <Menu
              n="sort"
              value={sort}
              set={(i) => {
                order(i);
                jump(1);
              }}
              options={[
                'Mới nhất',
                'Cũ nhất',
                'Tên A – Z',
                'Tên Z – A',
                'Dung lượng giảm dần',
              ]}
            />
            <button className="link" onClick={() => reset()}>
              <Icon n="reset" />
              Đặt lại
            </button>
          </div>
        </div>
        {!!selected.length && (
          <div className="picks">
            Đã chọn {selected.length} tệp
            <button onClick={() => open('reuse', selected)}>
              Gắn vào bài học
            </button>
            <button onClick={() => open('remove', selected)}>Xóa tệp</button>
            <button onClick={() => select([])}>Bỏ chọn</button>
          </div>
        )}
      </section>
      <div className="middle">
        <h2>
          {kind < 0 ? 'Tất cả tệp' : names[kinds[kind]]} <em>{rows.length}</em>
        </h2>
        {!!rows.length && (
          <small>
            Hiển thị {start + 1}–{Math.min(rows.length, start + 8)} trong{' '}
            {rows.length} tệp
          </small>
        )}
      </div>
      <section className={'gallery ' + (list ? 'list45' : '')}>
        {busy || error || !rows.length ? (
          <div className="box empty">
            {busy ? 'Đang tải…' : error || 'Không có tệp phù hợp.'}{' '}
            <button
              className="link"
              onClick={() => (error ? reload((v) => v + 1) : reset())}
            >
              {error ? 'Thử lại' : 'Đặt lại'}
            </button>
          </div>
        ) : (
          rows.slice(start, start + 8).map((a) => {
            const tick = chosen.includes(a.id);
            return (
              <article
                key={a.id}
                className={'box asset ' + (tick ? 'chosen' : '')}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.target === e.currentTarget && e.key === 'Enter')
                    open('detail', [a]);
                }}
                onClick={() => open('detail', [a])}
              >
                <div className={artClass(a)}>
                  <Artwork a={a} />
                  <button
                    className="tick"
                    aria-pressed={tick}
                    aria-label={'Chọn ' + title(a)}
                    onClick={(e) => {
                      e.stopPropagation();
                      select(
                        tick
                          ? chosen.filter((id) => id !== a.id)
                          : [...chosen, a.id],
                      );
                    }}
                  >
                    {tick && <Icon n="check" />}
                  </button>
                </div>
                <div className="caption">
                  <strong title={title(a)}>{title(a)}</strong>
                  <button
                    title="Thao tác"
                    onClick={(e) => {
                      e.stopPropagation();
                      open('more', [a]);
                    }}
                  >
                    <Icon n="more" />
                  </button>
                </div>
                <div className="assetfoot">
                  <span className={'filetype kind' + kinds.indexOf(a.kind)}>
                    <Icon n={symbols[a.kind]} />
                    {names[a.kind]}
                  </span>
                  <small>
                    {size(a.size_bytes)} · {date(a)}
                  </small>
                </div>
              </article>
            );
          })
        )}
      </section>
      {last > 1 && (
        <div className="paging">
          {Array.from({ length: last }, (_, i) => i + 1)
            .filter((i) => i === 1 || i === last || Math.abs(i - p) <= 2)
            .map((i) => (
              <button
                key={i}
                className={p === i ? 'on' : ''}
                onClick={() => {
                  jump(i);
                  document.querySelector('#lib .tools')?.scrollIntoView();
                }}
              >
                {i}
              </button>
            ))}
        </div>
      )}
      {modal && (
        <MediaModal
          {...modal}
          close={() => show(undefined)}
          done={(s) => {
            show(undefined);
            select([]);
            notify(s);
            if (modal.mode === 'upload') reset();
            load(true);
            reload((v) => v + 1);
          }}
        />
      )}
      {message && (
        <div className="toast45" role="status">
          {message}
        </div>
      )}
    </main>
  );
}
