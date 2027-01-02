'use client';
import { positionMenu } from '../menu-position';
import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { Icon, type SymbolName } from '../icons';
import { AccountDialog, Face, Pill, type Mode } from './account-dialog';
import {
  users,
  exportUsers,
  date,
  roles,
  statuses,
  type List,
  type Account,
} from './client';
import './accounts.css';
const options = [
  roles,
  statuses,
  { verified: 'Đã xác minh', unverified: 'Chưa xác minh' },
] as Record<string, string>[];
const fields = ['role', 'status', 'email'] as const;
const defaults = {
  q: '',
  role: '',
  status: '',
  email: '',
  page: 1,
  sort: 'date',
  order: 'desc',
};
const cards = ['all', 'active', 'pending', 'locked'] as const;
const badge: SymbolName[] = ['users', 'online', 'time', 'lock'],
  filters: SymbolName[] = ['shield', 'check', 'mail'];
export default function Accounts() {
  const [filter, set] = useState(defaults),
    [data, load] = useState<List>(),
    [error, fail] = useState(''),
    [busy, wait] = useState(true),
    [rev, reload] = useState(0),
    [menu, pop] = useState(-1),
    [toast, notify] = useState(''),
    [exporting, download] = useState(false),
    [modal, show] = useState<{ mode: Mode; user?: Account }>();
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(filter)) if (v) params.set(k, String(v));
  const query = params.toString(),
    n = data?.counts.total ?? 0,
    last = Math.ceil(n / 8),
    page = filter.page;
  useEffect(() => {
    const c = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const next = await users(query, 'GET', undefined, undefined, c.signal);
        if (c.signal.aborted) return;
        if (!next.items.length && page > 1) {
          set((old) => ({ ...old, page: 1 }));
          return;
        }
        load(next);
        fail('');
      } catch (e) {
        if (!c.signal.aborted) {
          load(undefined);
          fail((e as Error).message);
        }
      } finally {
        if (!c.signal.aborted) wait(false);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [query, rev, page]);
  useEffect(() => {
    const update = (e: Event) =>
      set((old) => ({
        ...old,
        q: String((e as CustomEvent).detail).slice(0, 254),
        page: 1,
      }));
    window.addEventListener('admin-search', update);
    return () => window.removeEventListener('admin-search', update);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => notify(''), 3500);
    return () => clearTimeout(t);
  }, [toast]);
  function apply(change: Partial<typeof defaults>) {
    pop(-1);
    set({ ...filter, page: 1, ...change });
  }
  function sort(key: string) {
    apply({
      sort: key,
      order: filter.sort === key && filter.order === 'asc' ? 'desc' : 'asc',
    });
  }
  async function csv() {
    download(true);
    try {
      await exportUsers(query);
    } catch (e) {
      notify((e as Error).message);
    } finally {
      download(false);
    }
  }
  function jump(i: number) {
    wait(true);
    apply({ page: i });
    document
      .querySelector('#directory14 .directory')
      ?.scrollIntoView({ block: 'start' });
  }
  const numbers = Array.from(
    new Set([
      1,
      ...[
        page - 1,
        page,
        page + 1,
        page === 1 ? 3 : page === last ? last - 2 : 0,
      ],
      last,
    ]),
  )
    .filter((v) => v > 0 && v <= last)
    .sort((a, b) => a - b);
  return (
    <main id="directory14">
      <div className="title">
        <div>
          <h1>Học viên và tài khoản</h1>
          <p>Quản lý thông tin, vai trò và quyền truy cập trên LingoStep.</p>
        </div>
        <div className="row14">
          <button
            className="btn white"
            onClick={csv}
            disabled={busy || !n || exporting}
          >
            <Icon n="download" />
            {exporting ? 'Đang xuất…' : 'Xuất CSV'}
          </button>
          <button className="btn solid" onClick={() => show({ mode: 'add' })}>
            <Icon n="plus" />
            Thêm tài khoản
          </button>
        </div>
      </div>
      <section className="stats">
        {cards.map((k, i) => (
          <button
            key={k}
            className="box"
            style={
              {
                '--c': ['#00876c', '#366fda', '#d5810b', '#d94c55'][i],
                '--bg': ['#ddf8ed', '#e6f1ff', '#fff2db', '#ffeaed'][i],
              } as CSSProperties
            }
            aria-pressed={filter.status === (i ? k : '')}
            onClick={() => apply(i ? { status: k } : defaults)}
          >
            <div className="ico">
              <Icon n={badge[i]} />
            </div>
            <div>
              <small>
                {
                  [
                    'Tổng tài khoản',
                    'Đang hoạt động',
                    'Chờ xác minh',
                    'Đã khóa',
                  ][i]
                }
              </small>
              <b>{data?.counts[k]?.toLocaleString('vi-VN') ?? '—'}</b>
            </div>
          </button>
        ))}
      </section>
      <section className="box directory" aria-busy={busy}>
        <div className="tabs">
          <h2>
            Danh sách tài khoản <span>{n}</span>
          </h2>
          <button className="link" onClick={() => apply(defaults)}>
            <Icon n="reset" />
            Đặt lại bộ lọc
          </button>
        </div>
        <div className="filters142">
          <label className="search">
            <Icon n="search" />
            <input
              type="search"
              aria-label="Tìm tài khoản"
              maxLength={254}
              placeholder="Tìm theo tên, email hoặc mã tài khoản…"
              value={filter.q}
              onChange={(e) => apply({ q: e.target.value })}
            />
          </label>
          <div className="filterLeft">
            {fields.map((f, i) => (
              <div
                className="menu14"
                key={f}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) pop(-1);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') pop(-1);
                }}
              >
                <button
                  className={'mini ' + (filter[f] ? 'selected' : '')}
                  aria-expanded={i === menu}
                  onClick={() => pop(menu === i ? -1 : i)}
                >
                  <Icon n={filters[i]} />
                  {options[i][filter[f]] ||
                    ['Vai trò', 'Trạng thái', 'Email'][i]}
                  <Icon n="down" />
                </button>
                {menu === i && (
                  <div ref={positionMenu} className="pop">
                    {Object.entries({ '': 'Tất cả', ...options[i] }).map(
                      ([v, label]) => (
                        <button
                          key={v}
                          className={filter[f] === v ? 'on' : ''}
                          onClick={() => apply({ [f]: v })}
                        >
                          {label}
                        </button>
                      ),
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th>
                <button className="sort" onClick={() => sort('name')}>
                  Tài khoản <Icon n="sort" />
                </button>
              </th>
              <th>Vai trò</th>
              <th>Trạng thái</th>
              <th>
                <button className="sort" onClick={() => sort('date')}>
                  Ngày tham gia <Icon n="sort" />
                </button>
              </th>
              <th>Đăng nhập cuối</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {data?.items.map((u) => (
              <tr key={u.id} onClick={() => show({ mode: 'view', user: u })}>
                <td>
                  <button className="person">
                    <Face user={u} />
                    <div>
                      {u.name}
                      {u.verified && (
                        <i className="check" title="Email đã xác minh">
                          <Icon n="check" />
                        </i>
                      )}
                      <small>{u.email}</small>
                    </div>
                  </button>
                </td>
                <td>
                  {u.roles.map((r) => (
                    <div
                      className={'role r' + Object.keys(roles).indexOf(r)}
                      key={r}
                    >
                      <Icon
                        n={
                          r === 'admin'
                            ? 'shield'
                            : r === 'teacher'
                              ? 'book'
                              : 'cap'
                        }
                      />
                      {roles[r]}
                    </div>
                  ))}
                </td>
                <td>
                  <Pill user={u} />
                </td>
                <td>{date(u.created)}</td>
                <td>
                  {u.last
                    ? new Date(u.last).toLocaleString('vi-VN', {
                        timeZone: 'Asia/Ho_Chi_Minh',
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })
                    : 'Chưa đăng nhập'}
                </td>
                <td>
                  <div className="ops">
                    {(['view', 'roles', 'more'] as const).map((mode, i) => (
                      <button
                        key={mode}
                        title={
                          ['Xem chi tiết', 'Phân quyền', 'Thao tác khác'][i]
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          show({ mode, user: u });
                        }}
                      >
                        <Icon
                          n={i === 0 ? 'eye' : i === 1 ? 'shield' : 'more'}
                        />
                      </button>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!n && (
          <div className="empty">
            {error ? (
              <button onClick={() => reload(rev + 1)}>{error} Thử lại</button>
            ) : busy ? (
              'Đang tải…'
            ) : (
              'Không có tài khoản phù hợp.'
            )}
          </div>
        )}
        {!!n && (
          <div className="pager">
            <div>
              Hiển thị {(page - 1) * 8 + 1}–{Math.min(page * 8, n)} trong {n}{' '}
              tài khoản
            </div>
            <div className="paging">
              <button
                disabled={page <= 1 || busy}
                onClick={() => jump(page - 1)}
                aria-label="Trang trước"
              >
                <Icon n="prev" />
              </button>
              {numbers.map((v, i) => (
                <div key={v}>
                  {i > 0 && v > numbers[i - 1] + 1 ? '… ' : ''}
                  <button
                    className={page === v ? 'chosen' : ''}
                    disabled={busy}
                    onClick={() => {
                      if (page !== v) jump(v);
                    }}
                  >
                    {v}
                  </button>
                </div>
              ))}
              <button
                disabled={page >= last || busy}
                onClick={() => jump(page + 1)}
                aria-label="Trang sau"
              >
                <Icon n="next" />
              </button>
            </div>
          </div>
        )}
      </section>
      {modal && (
        <AccountDialog
          initial={modal.mode}
          user={modal.user}
          me={data?.me ?? ''}
          close={() => show(undefined)}
          saved={(msg) => {
            if (modal.mode === 'add') apply(defaults);
            show(undefined);
            notify(msg);
            reload(rev + 1);
          }}
        />
      )}
      {toast && (
        <div id="toast" role="status">
          {toast}
        </div>
      )}
    </main>
  );
}
