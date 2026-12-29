'use client';
import { useState, useEffect, useRef } from 'react';
import { request } from '../../student/client';
import { Attachment, UploadTools, type ChatFile } from '../attachments';
import { icon } from '../icons';
import './groups.css';
const labels = {
  owner: 'Trưởng nhóm',
  admin: 'Quản trị viên',
  member: 'Thành viên',
  invited: 'Đã mời',
};
type Person = { id: string; name: string };
type Row = Person & { role: keyof typeof labels };
type Msg = {
  id: string;
  name: string;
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
function useLive(load: () => Promise<void>) {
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
    window.addEventListener('groups-changed', sync);
    window.addEventListener('focus', sync);
    return () => {
      active = false;
      window.removeEventListener('groups-changed', sync);
      window.removeEventListener('focus', sync);
    };
  }, []);
}
export default function Groups() {
  const [list, set] = useState<Row[]>(),
    [id, select] = useState(''),
    [error, fail] = useState(''),
    [busy, lock] = useState(false);
  useLive(async () => {
    try {
      const rows = await request<Row[]>(url);
      set(rows);
      select((old) => (rows.some((r) => r.id === old) ? old : ''));
    } catch {
      fail('Không tải được nhóm.');
    }
  });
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
                  <small>{labels[g.role]}</small>
                </span>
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
    [panel, toggle] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const changed = useRef(new Set<string>());
  useEffect(() => {
    function track(event: Event) {
      const detail = (event as CustomEvent).detail;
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
        if (!old || !d.more) return d;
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
          <div className="talk55">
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
                  {m.reply && (
                    <blockquote>
                      {m.reply.name} · {m.reply.body}
                    </blockquote>
                  )}
                  {m.file ? (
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
                    <span>{m.body}</span>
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
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (draft.trim())
                  void run(async () => {
                    await request(path, 'POST', {
                      body: draft,
                      reply: reply?.id,
                    });
                    quote(undefined);
                    write('');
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
                placeholder="Nhắn tin cho nhóm…"
                maxLength={3000}
                value={draft}
                readOnly={busy}
                onChange={(e) => write(e.target.value)}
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
