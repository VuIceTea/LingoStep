'use client';
import { useState, useEffect, useRef } from 'react';
import { request } from '../../student/client';
import { Attachment, UploadTools, type ChatFile } from '../attachments';
import { StudyCard, StudyTools, type Activity } from './study';
import { icon } from '../icons';
import './groups.css';
const labels = {
  owner: 'Trưởng nhóm',
  admin: 'Quản trị viên',
  member: 'Thành viên',
  invited: 'Đã mời',
};
type Person = { id: string; name: string };
type Row = Person & {
  muted: boolean;
  unread: number;
  mentioned: boolean;
  role: keyof typeof labels;
};
type Msg = {
  study: Activity | null;
  id: string;
  name: string;
  mentioned: boolean;
  pinned: boolean;
  recalled: boolean;
  mine: boolean;
  body: string;
  file: ChatFile | null;
  reply: { name: string; body: string } | null;
  reactions: { emoji: string; mine: boolean; count: number }[];
  time: string;
};
type Detail = {
  me: string;
  role: Row['role'];
  members: Row[];
  messages: Msg[];
  more: boolean;
};
const url = 'me/groups';
function refresh() {
  window.dispatchEvent(new Event('groups-changed'));
}
function useLive(load: () => Promise<void>, summary = false) {
  const current = useRef(load);
  useEffect(() => {
    current.current = load;
  });
  useEffect(() => {
    let active = true,
      running = false,
      again = false;
    async function sync() {
      if (running) {
        again = true;
        return;
      }
      running = true;
      do {
        again = false;
        await current.current();
      } while (active && again);
      running = false;
    }
    void sync();
    if (summary) window.addEventListener('group-summary', sync);
    window.addEventListener('groups-changed', sync);
    window.addEventListener('focus', sync);
    return () => {
      active = false;
      window.removeEventListener('group-summary', sync);
      window.removeEventListener('groups-changed', sync);
      window.removeEventListener('focus', sync);
    };
  }, [summary]);
}
export default function Groups() {
  const [list, set] = useState<Row[]>(),
    [id, select] = useState(''),
    [error, fail] = useState(''),
    [busy, lock] = useState(false);
  const initial = useRef(true);
  useLive(async () => {
    try {
      const rows = await request<Row[]>(url);
      set(rows);
      const requested = initial.current
        ? new URLSearchParams(location.search).get('group')
        : null;
      initial.current = false;
      select(
        (old) =>
          rows.find((r) => r.id === (requested || old) && r.role !== 'invited')
            ?.id || '',
      );
    } catch {
      fail('Không tải được nhóm.');
    }
  }, true);
  const group = list?.find((g) => g.id === id);
  async function change(action: string, gid: string, name?: string) {
    lock(true);
    fail('');
    try {
      const data = await request<{ id: string }>(
        gid ? url + '/' + gid : url,
        gid ? 'PUT' : 'POST',
        gid ? { action } : { name },
      );
      select(action === 'decline' ? '' : data.id);
      refresh();
    } catch {
      fail('Không thể cập nhật nhóm. Vui lòng thử lại.');
    } finally {
      lock(false);
    }
  }
  return (
    <div id="groups55" className={group ? 'opened' : ''}>
      <a href="/messages">← Tin nhắn cá nhân</a>
      {error && (
        <button
          onClick={() => {
            fail('');
            refresh();
          }}
        >
          {error} Thử lại
        </button>
      )}
      <div className="grid55">
        <aside>
          <h1>Nhóm học tập</h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = e.currentTarget;
              const name = String(new FormData(f).get('name')).trim();
              if (name) {
                void change('create', '', name);
                f.reset();
              }
            }}
          >
            <input
              required
              name="name"
              maxLength={80}
              placeholder="Tên nhóm mới"
            />
            <button className="green" disabled={busy}>
              Tạo nhóm
            </button>
          </form>
          {!list
            ? 'Đang tải…'
            : !list.length
              ? 'Bạn chưa tham gia nhóm nào.'
              : null}
          {list
            ?.filter((g) => g.role === 'invited')
            .map((g) => (
              <div className="invite55" key={g.id}>
                <small>Lời mời tham gia</small>
                <strong>{g.name}</strong>
                <button
                  disabled={busy}
                  className="green"
                  onClick={() => change('accept', g.id)}
                >
                  Tham gia
                </button>{' '}
                <button disabled={busy} onClick={() => change('decline', g.id)}>
                  Từ chối
                </button>
              </div>
            ))}
          {list
            ?.filter((g) => g.role !== 'invited')
            .map((g) => (
              <button
                key={g.id}
                className={'item55 ' + (g.id === id ? 'selected' : '')}
                onClick={() => select(g.id)}
              >
                {icon('users', 23)}
                <span>
                  {g.name}
                  <small>
                    {labels[g.role]}
                    {g.muted ? ' · Đã tắt báo' : ''}
                  </small>
                </span>
                {!!g.unread && (
                  <b className="count58">
                    {g.mentioned ? '@ ' : ''}
                    {g.unread}
                  </b>
                )}
              </button>
            ))}
        </aside>
        {group && group.role !== 'invited' ? (
          <Room key={id} group={group} close={() => select('')} />
        ) : (
          <div className="empty55">
            {icon('users', 50)}
            <h2>Cùng nhau học tốt hơn</h2>Chọn một nhóm hoặc tạo nhóm để mời bạn
            học.
          </div>
        )}
      </div>
    </div>
  );
}
function Room({ group, close }: { group: Row; close: () => void }) {
  const path = url + '/' + group.id;
  const [data, set] = useState<Detail>(),
    [reply, quote] = useState<Msg>(),
    [picker, pick] = useState(''),
    [draft, write] = useState(''),
    [error, fail] = useState(''),
    [busy, lock] = useState(false),
    [people, show] = useState<Person[]>(),
    [library, openLibrary] = useState(() =>
      new URLSearchParams(location.search).has('study'),
    ),
    [panel, toggle] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [tags, tag] = useState<Person[]>([]),
    [typing, setTyping] = useState<string[]>([]);
  const needle = draft.match(/(?:^|\s)@([^@\s]*)$/u)?.[1];
  const options =
    needle === undefined
      ? []
      : (data?.members
          .filter(
            (p) =>
              p.id !== data.me &&
              p.role !== 'invited' &&
              !tags.some((t) => t.id === p.id) &&
              p.name.toLowerCase().includes(needle.toLowerCase()),
          )
          .slice(0, 6) ?? []);
  const writers = data?.members
    .filter((p) => typing.includes(p.id))
    .map((p) => p.name)
    .join(', ');
  const idle = useRef<number | undefined>(undefined),
    stamp = useRef(0);
  function typingSignal(active: boolean) {
    clearTimeout(idle.current);
    if (!active && !stamp.current) return;
    if (active)
      idle.current = window.setTimeout(() => typingSignal(false), 2200);
    if (active && Date.now() - stamp.current < 1400) return;
    stamp.current = active ? Date.now() : 0;
    void request(path, 'PUT', { action: 'typing', active }).catch(() => {});
  }
  useEffect(() => {
    const timers = new Map<string, number>();
    function receive(e: Event) {
      const { group: room, user, active } = (e as CustomEvent).detail;
      if (room !== group.id) return;
      clearTimeout(timers.get(user));
      const stop = () => setTyping((old) => old.filter((v) => v !== user));
      if (!active) return stop();
      setTyping((old) => [...old.filter((v) => v !== user), user]);
      timers.set(user, window.setTimeout(stop, 4000));
    }
    window.addEventListener('group-typing', receive);
    return () => {
      window.removeEventListener('group-typing', receive);
      timers.forEach((n) => clearTimeout(n));
      clearTimeout(idle.current);
    };
  }, [group.id]);
  const log = useRef<HTMLDivElement>(null);
  const changed = useRef(new Set<string>());
  useEffect(() => {
    function track(event: Event) {
      const detail = (event as CustomEvent).detail;
      if (detail?.group === group.id && detail.message === 'reset')
        quote(undefined);
      if (detail?.group === group.id && detail.message)
        changed.current.add(detail.message);
    }
    window.addEventListener('groups-changed', track);
    return () => window.removeEventListener('groups-changed', track);
  }, [group.id]);
  useLive(async () => {
    try {
      const pending = changed.current;
      changed.current = new Set();
      const d = await request<Detail>(path);
      // Reactions can affect a loaded message outside the newest page.
      const updates = new Map<string, Msg>();
      for (const id of pending) {
        if (d.messages.some((m) => m.id === id) || updates.has(id)) continue;
        const index = data?.messages.findIndex((m) => m.id === id) ?? -1;
        if (index < 0) continue;
        const before = data?.messages[index + 1]?.id;
        if (!before) continue;
        const page = await request<Detail>(path + '?before=' + before);
        for (const m of page.messages) updates.set(m.id, m);
      }
      set((old) => {
        if (pending.has('reset') || !old || !d.more) return d;
        const index = old.messages.findIndex((m) => m.id === d.messages[0].id);
        return index < 0
          ? d
          : {
              ...d,
              more: old.more,
              messages: [
                ...old.messages
                  .slice(0, index)
                  .map((m) => updates.get(m.id) ?? m),
                ...d.messages,
              ],
            };
      });
    } catch {
      set(undefined);
      fail('Không thể mở cuộc trò chuyện.');
    }
  });
  function react(m: Msg, emoji: string) {
    pick('');
    void run(async () => {
      await request(path, 'PUT', {
        action: 'react',
        id: m.id,
        emoji: m.reactions.some((r) => r.mine && r.emoji === emoji)
          ? null
          : emoji,
      });
      refresh();
    });
  }
  const last = data?.messages.at(-1)?.id;
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [last]);
  useEffect(() => {
    function read() {
      if (
        !last ||
        !group.unread ||
        document.hidden ||
        library ||
        !log.current?.offsetHeight
      )
        return;
      void request(path, 'PUT', { action: 'read', through: last })
        .then(() => window.dispatchEvent(new Event('group-summary')))
        .catch(() => {});
    }
    read();
    document.addEventListener('visibilitychange', read);
    window.addEventListener('focus', read);
    return () => {
      document.removeEventListener('visibilitychange', read);
      window.removeEventListener('focus', read);
    };
  }, [last, group.unread, path, panel, library]);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    lock(true);
    fail('');
    try {
      await fn();
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Thao tác thất bại.');
    } finally {
      lock(false);
    }
  }
  function action(action: string, user?: string) {
    const name =
      action === 'rename'
        ? prompt('Tên nhóm mới', group.name)?.trim()
        : undefined;
    if (action === 'rename' && (!name || name.length > 80)) return;
    const confirmText: Record<string, string> = {
      delete: 'Giải tán nhóm và xóa toàn bộ tin nhắn?',
      leave: 'Rời khỏi nhóm này?',
      transfer: 'Chuyển quyền trưởng nhóm cho học viên này?',
      remove: 'Xóa thành viên hoặc hủy lời mời này?',
    };
    if (confirmText[action] && !confirm(confirmText[action])) return;
    void run(async () => {
      await request(path, 'PUT', { action, user, name });
      if (['leave', 'delete'].includes(action)) close();
      refresh();
    });
  }
  function modify(m: Msg, action: string) {
    if (
      action === 'hide' &&
      !confirm('Xóa tin nhắn phía bạn? Thành viên khác vẫn xem được.')
    )
      return;
    if (
      action === 'recall' &&
      !confirm('Thu hồi tin nhắn này với tất cả thành viên?')
    )
      return;
    void run(async () => {
      await request(path, 'PUT', { id: m.id, action });
      const reset = ['hide', 'recall'].includes(action);
      window.dispatchEvent(
        new CustomEvent('groups-changed', {
          detail: { group: group.id, message: reset ? 'reset' : m.id },
        }),
      );
    });
  }
  const owner = data?.role === 'owner',
    manage = owner || data?.role === 'admin';
  return (
    <div className={'room55 ' + (panel ? 'panel55' : '')}>
      <div className="top55">
        <button aria-label="Danh sách nhóm" onClick={close}>
          ←
        </button>
        <strong>
          {group.name}
          <small>
            {data?.members.filter((p) => p.role !== 'invited').length} thành
            viên
          </small>
        </strong>
        <button
          title="Tìm kiếm và thư viện nhóm"
          aria-label="Thư viện nhóm"
          onClick={() => openLibrary(true)}
        >
          {icon('search')}
          <span className="title57">Thư viện</span>
        </button>
        <button className="toggle55" onClick={() => toggle(!panel)}>
          {panel ? 'Trò chuyện' : 'Thành viên'}
        </button>
      </div>
      {error && (
        <button
          className="err55"
          onClick={() => {
            fail('');
            refresh();
          }}
        >
          {error} ×
        </button>
      )}
      {data && (
        <>
          {library && (
            <Library
              muted={group.muted}
              path={path}
              close={() => openLibrary(false)}
              manage={manage}
              modify={modify}
              busy={busy}
              error={error}
            />
          )}
          <div className="talk55">
            <StudyTools path={path} />
            <div className="log55" ref={log} role="log">
              {data.more && (
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const older = await request<Detail>(
                        path + '?before=' + data.messages[0].id,
                      );
                      const height = log.current?.scrollHeight || 0;
                      set((old) =>
                        old && old.messages[0]?.id === data.messages[0].id
                          ? {
                              ...old,
                              more: older.more,
                              messages: [...older.messages, ...old.messages],
                            }
                          : old,
                      );
                      requestAnimationFrame(() => {
                        if (log.current)
                          log.current.scrollTop +=
                            log.current.scrollHeight - height;
                      });
                    })
                  }
                >
                  Tin nhắn trước
                </button>
              )}
              {!last && <p>Hãy gửi lời chào đầu tiên đến nhóm!</p>}
              {data.messages.map((m) => (
                <div key={m.id} className={'msg55 ' + (m.mine ? 'own55' : '')}>
                  <small>
                    {m.mine ? 'Bạn' : m.name} ·{' '}
                    {new Date(m.time).toLocaleString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                      day: '2-digit',
                      month: '2-digit',
                    })}
                  </small>
                  {m.pinned && (
                    <small className="pin57">{icon('pin', 14)} Đã ghim</small>
                  )}
                  {m.recalled ? (
                    <em>Tin nhắn đã thu hồi</em>
                  ) : (
                    <>
                      {m.reply && (
                        <blockquote>
                          {m.reply.name} · {m.reply.body}
                        </blockquote>
                      )}
                      {m.study ? (
                        <StudyCard
                          path={path}
                          title={m.body}
                          id={m.id}
                          study={m.study}
                          muted={group.muted}
                        />
                      ) : m.file ? (
                        <Attachment
                          group
                          file={m.file}
                          id={m.id}
                          loaded={() => {
                            if (m.id === last && log.current)
                              log.current.scrollTop = log.current.scrollHeight;
                          }}
                        />
                      ) : (
                        <span>
                          {m.mentioned && (
                            <b className="mention58">@ Đã nhắc bạn</b>
                          )}
                          {m.body}
                        </span>
                      )}
                      <div className="actions56">
                        <button
                          disabled={busy}
                          onClick={() => {
                            quote(m);
                            pick('');
                          }}
                        >
                          ↩ Trả lời
                        </button>
                        <button
                          aria-label="Thả cảm xúc"
                          aria-expanded={picker === m.id}
                          onClick={() => pick(picker === m.id ? '' : m.id)}
                        >
                          {icon('smile', 16)}
                        </button>
                        {m.reactions.map((r) => (
                          <button
                            disabled={busy}
                            aria-pressed={r.mine}
                            key={r.emoji}
                            onClick={() => react(m, r.emoji)}
                          >
                            {r.emoji} {r.count}
                          </button>
                        ))}
                      </div>
                      {picker === m.id && (
                        <div className="actions56">
                          {['👍', '❤️', '😂', '😮', '😢', '👏'].map((e) => (
                            <button
                              disabled={busy}
                              key={e}
                              onClick={() => react(m, e)}
                            >
                              {e}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                  <Controls m={m} manage={manage} busy={busy} modify={modify} />
                </div>
              ))}
            </div>
            {reply && (
              <blockquote>
                <button
                  aria-label="Hủy trả lời"
                  onClick={() => quote(undefined)}
                >
                  ×
                </button>
                Trả lời {reply.name} ·{' '}
                {reply.file?.name || reply.body.slice(0, 120)}
              </blockquote>
            )}
            {writers && <small role="status">{writers} đang nhập…</small>}
            {!!options.length && (
              <div className="suggest58">
                {options.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => {
                      const next =
                        draft.slice(0, draft.lastIndexOf('@')) +
                        '@' +
                        p.name +
                        ' ';
                      if (next.length <= 3000 && tags.length < 20) {
                        write(next);
                        tag([...tags, p]);
                        input.current?.focus();
                      }
                    }}
                  >
                    @{p.name}
                  </button>
                ))}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (draft.trim())
                  void run(async () => {
                    await request(path, 'POST', {
                      body: draft,
                      mentions: tags
                        .filter(
                          (t) =>
                            draft.includes('@' + t.name) &&
                            data.members.some(
                              (p) => p.id === t.id && p.role !== 'invited',
                            ),
                        )
                        .map((t) => t.id),
                      reply: reply?.id,
                    });
                    quote(undefined);
                    write('');
                    tag([]);
                    typingSignal(false);
                    refresh();
                  });
              }}
            >
              <UploadTools
                group
                peer={group.id}
                name={group.name}
                reply={reply?.id}
                sent={() => {
                  quote(undefined);
                  refresh();
                }}
              />
              <input
                ref={input}
                onBlur={() => typingSignal(false)}
                placeholder="Nhắn tin cho nhóm…"
                maxLength={3000}
                value={draft}
                readOnly={busy}
                onChange={(e) => {
                  const value = e.target.value;
                  write(value);
                  tag((old) => old.filter((t) => value.includes('@' + t.name)));
                  typingSignal(!!value.trim());
                }}
              />
              <button
                className="green"
                aria-label="Gửi"
                disabled={!draft.trim() || busy}
              >
                {icon('send', 20)}
              </button>
            </form>
          </div>
          <div className="members55">
            <button
              className="notify58"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await request(path, 'PUT', {
                    action: 'mute',
                    active: !group.muted,
                  });
                  window.dispatchEvent(new Event('group-summary'));
                })
              }
            >
              {icon(group.muted ? 'bell' : 'mute')}{' '}
              {group.muted ? 'Bật thông báo' : 'Tắt thông báo'}
            </button>
            {manage && (
              <>
                <h3>Mời bạn học</h3>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const q = String(
                      new FormData(e.currentTarget).get('q'),
                    ).trim();
                    void run(async () =>
                      show(
                        (
                          await request<{ items: Person[] }>(
                            'me/follows/discover?q=' +
                              encodeURIComponent(q) +
                              '&level=0&tier=0&follow=0&sort=0&page=1',
                          )
                        ).items,
                      ),
                    );
                  }}
                >
                  <input name="q" placeholder="Tìm học viên" maxLength={100} />
                  <button aria-label="Tìm" disabled={busy}>
                    {icon('search')}
                  </button>
                </form>
                {people && (
                  <div className="invite55">
                    <button onClick={() => show(undefined)}>
                      Đóng kết quả
                    </button>
                    {!people.length && <small>Không tìm thấy học viên.</small>}
                    {people.map(
                      (p) =>
                        p.id !== data.me &&
                        !data.members.some((m) => m.id === p.id) && (
                          <div key={p.id}>
                            {p.name}{' '}
                            <button
                              disabled={busy}
                              onClick={() => action('invite', p.id)}
                            >
                              Mời
                            </button>
                          </div>
                        ),
                    )}
                  </div>
                )}
              </>
            )}
            <h3>Thành viên</h3>
            {data.members.map((m) => (
              <div className="person55" key={m.id}>
                <strong>
                  {m.name}
                  {m.id === data.me ? ' (bạn)' : ''}
                </strong>
                <small>{labels[m.role]}</small>
                {manage &&
                  m.id !== data.me &&
                  m.role !== 'owner' &&
                  (owner || m.role !== 'admin') && (
                    <details>
                      <summary>Quản lý</summary>
                      {owner && m.role !== 'invited' && (
                        <>
                          <button
                            onClick={() =>
                              action(
                                m.role === 'admin' ? 'demote' : 'promote',
                                m.id,
                              )
                            }
                          >
                            {m.role === 'admin'
                              ? 'Hạ quyền'
                              : 'Làm quản trị viên'}
                          </button>
                          <button onClick={() => action('transfer', m.id)}>
                            Chuyển trưởng nhóm
                          </button>
                        </>
                      )}
                      <button
                        className="danger55"
                        onClick={() => action('remove', m.id)}
                      >
                        {m.role === 'invited' ? 'Hủy lời mời' : 'Xóa khỏi nhóm'}
                      </button>
                    </details>
                  )}
              </div>
            ))}
            {manage && (
              <button onClick={() => action('rename')}>Đổi tên</button>
            )}{' '}
            <button
              className="danger55"
              onClick={() => action(owner ? 'delete' : 'leave')}
            >
              {owner ? 'Giải tán nhóm' : 'Rời nhóm'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

type Tools = {
  manage: boolean;
  busy: boolean;
  modify: (m: Msg, action: string) => void;
};
function Controls({ m, manage, busy, modify }: Tools & { m: Msg }) {
  return (
    <div className="actions56 options57">
      {manage && !m.recalled && (
        <button
          disabled={busy}
          onClick={() => modify(m, m.pinned ? 'unpin' : 'pin')}
        >
          {icon('pin', 14)} {m.pinned ? 'Bỏ ghim' : 'Ghim'}
        </button>
      )}
      {m.mine && !m.recalled && (
        <button disabled={busy} onClick={() => modify(m, 'recall')}>
          Thu hồi
        </button>
      )}
      <button disabled={busy} onClick={() => modify(m, 'hide')}>
        Xóa phía tôi
      </button>
    </div>
  );
}
const tabs = {
  study: 'Học nhóm',
  search: 'Tất cả',
  pins: 'Đã ghim',
  images: 'Hình ảnh',
  files: 'Tài liệu',
  audio: 'Âm thanh',
};
function Library({
  muted,
  path,
  close,
  error,
  ...tools
}: Tools & { muted: boolean; path: string; close: () => void; error: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [kind, choose] = useState(() =>
      new URLSearchParams(location.search).has('study') ? 'study' : 'search',
    ),
    [q, search] = useState(''),
    [before, page] = useState<string[]>([]),
    [result, set] = useState<Detail>(),
    [failed, fail] = useState(false);
  const query =
    path +
    '?kind=' +
    kind +
    '&q=' +
    encodeURIComponent(q) +
    (before.length ? '&before=' + before.at(-1) : '');
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    let alive = true,
      seq = 0;
    async function load() {
      const n = ++seq;
      try {
        const d = await request<Detail>(query);
        if (alive && seq === n) {
          set(d);
          fail(false);
        }
      } catch {
        if (alive && seq === n) {
          set(undefined);
          fail(true);
        }
      }
    }
    void load();
    window.addEventListener('groups-changed', load);
    return () => {
      alive = false;
      window.removeEventListener('groups-changed', load);
    };
  }, [query]);
  return (
    <dialog
      ref={dialog}
      className="library57"
      onClose={close}
      aria-label="Thư viện nhóm"
    >
      <div className="chatRow">
        <h2>Thư viện nhóm</h2>
        <button onClick={close} aria-label="Đóng thư viện">
          ×
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const term = String(new FormData(e.currentTarget).get('q')).trim();
          if (term !== q || before.length) {
            set(undefined);
            search(term);
            page([]);
          } else refresh();
        }}
      >
        <input
          name="q"
          type="search"
          placeholder="Tìm nội dung hoặc tên tệp"
          maxLength={100}
        />
        <button className="green">Tìm kiếm</button>
      </form>
      <div className="tabs57">
        {Object.entries(tabs).map(([key, label]) => (
          <button
            key={key}
            aria-pressed={kind === key}
            onClick={() => {
              if (kind !== key) {
                set(undefined);
                choose(key);
                page([]);
              }
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="results57" key={query}>
        {failed ? (
          <button onClick={refresh}>Tải lại thư viện</button>
        ) : !result ? (
          'Đang tải…'
        ) : !result.messages.length ? (
          'Không tìm thấy tin nhắn.'
        ) : (
          result.messages
            .slice()
            .reverse()
            .map((m) => (
              <div key={m.id} className="result57">
                <strong>{m.name}</strong>
                <small>
                  {new Date(m.time).toLocaleString('vi-VN')}
                  {m.pinned ? ' · Đã ghim' : ''}
                </small>
                {m.study ? (
                  <StudyCard
                    path={path}
                    title={m.body}
                    id={m.id}
                    study={m.study}
                    muted={muted}
                  />
                ) : m.file ? (
                  <Attachment group id={m.id} file={m.file} loaded={() => {}} />
                ) : (
                  <p>{m.body}</p>
                )}
                <Controls m={m} {...tools} />
              </div>
            ))
        )}
      </div>
      <div className="chatRow">
        {!!before.length && (
          <button
            onClick={() => {
              set(undefined);
              page(before.slice(0, -1));
            }}
          >
            Trang trước
          </button>
        )}
        {result?.more && (
          <button
            onClick={() => {
              set(undefined);
              page([...before, result.messages[0].id]);
            }}
          >
            Trang sau
          </button>
        )}
      </div>
    </dialog>
  );
}
