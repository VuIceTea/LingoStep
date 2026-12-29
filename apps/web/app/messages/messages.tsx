'use client';
import { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { request } from '../student/client';
import { icon } from './icons';
import { useTyping } from './use-typing';
import { Attachment, UploadTools, type ChatFile } from './attachments';
import { ChatLibrary, type Category } from './chat-library';
import { MessageActions } from './message-actions';
import { ChatSafety, type SafetyView } from './chat-safety';
import './messages.css';

type Peer = {
  goal?: string;
  english?: string;
  id: string;
  name: string;
  avatar: string | null;
  online?: boolean;
  title?: string;
  level?: number;
};
type Thread = Peer & {
  muted: boolean;
  restricted: boolean;
  unread: number;
  preview: string | null;
  own: boolean;
  at: string;
};
type Lesson = {
  id: string;
  title: string;
  course_id: string;
  course: { title: string };
};
type Message = {
  pinned: boolean;
  reply: { id: string; own: boolean; text: string | null } | null;
  mine: string | null;
  theirs: string | null;
  recalled: boolean;
  file?: ChatFile | null;
  id: string;
  body: string | null;
  lesson: string | null;
  at: string;
  own: boolean;
  read: boolean;
};
type History = { more: boolean; items: Message[] };
type Room = History & {
  pin: { id: string; label: string } | null;
  canSend: boolean;
  muted: boolean;
  blocked: boolean;
  restricted: boolean;
  publicProfile: boolean;
  sharing: boolean;
  peer: Peer;
  lessons: Lesson[];
};
const url = 'me/messages';
const normalize = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('đ', 'd');
const time = (d: string) =>
  new Date(d).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });
const day = (d: string) => new Date(d).toLocaleDateString('vi-VN');
function avatar(p: Peer) {
  const [background, color] = [
    ['#eee7ff', '#6845b9'],
    ['#ffe8df', '#b9461b'],
    ['#e0efff', '#225eae'],
    ['#fff0cd', '#a76100'],
    ['#dcf5ec', '#087965'],
  ][p.id.charCodeAt(0) % 5];
  return (
    <span
      className={'photo avatar49 ' + (p.online ? 'online' : '')}
      style={{ background, color }}
    >
      {p.avatar ? (
        <img alt="" referrerPolicy="no-referrer" src={p.avatar} />
      ) : (
        p.name
          .trim()
          .split(/\s+/)
          .slice(-2)
          .map((s) => s[0])
          .join('')
          .toUpperCase()
      )}
    </span>
  );
}
export default function Messages() {
  const [threads, inbox] = useState<Thread[]>(),
    [id, select] = useState(''),
    [room, show] = useState<Room>(),
    [filter, search] = useState(''),
    [only, unread] = useState(false),
    [hide, toggle] = useState(false),
    [replyId, replyTo] = useState(''),
    [emoji, pop] = useState(false),
    [drafts, draft] = useState<Record<string, string>>({}),
    [busy, sending] = useState(false),
    [error, warn] = useState(''),
    [revision, refresh] = useState(0),
    [library, browse] = useState<Category>(),
    [safety, manage] = useState<SafetyView>(),
    [modal, open] = useState(''),
    [term, find] = useState(''),
    [people, results] = useState<Peer[]>(),
    [older, loading] = useState(false);
  const { typing, signal } = useTyping(id);
  const dialog = useRef<HTMLDialogElement>(null),
    stream = useRef<HTMLDivElement>(null),
    input = useRef<HTMLInputElement>(null),
    stick = useRef(true),
    height = useRef(0);
  const active = room?.peer.id === id ? room : undefined,
    peer = active?.peer;
  const reply = active?.items.find((m) => m.id === replyId && !m.recalled);
  const target = useRef(''),
    loaded = useRef(0);
  function libraryTab(tab: Category) {
    open('');
    browse(tab);
  }
  function jump(mid: string) {
    browse(undefined);
    target.current = mid;
    stick.current = false;
    warn('');
    sync();
  }
  useLayoutEffect(() => {
    loaded.current = active?.items.length || 0;
  }, [active]);
  useEffect(() => {
    if (replyId && !reply) replyTo('');
  }, [replyId, reply]);
  function answer(mid: string) {
    replyTo(mid);
    pop(false);
    input.current?.focus();
  }
  function sync() {
    refresh((v) => v + 1);
  }
  function choose(next: string) {
    if (next === id && !room) sync();
    if (next !== id) {
      target.current = '';
      browse(undefined);
      replyTo('');
      show(undefined);
      select(next);
      stick.current = true;
      height.current = 0;
    }
    warn('');
    open('');
    pop(false);
    history.replaceState(
      null,
      '',
      next ? '/messages?peer=' + next : '/messages',
    );
  }
  useEffect(() => {
    const initial = new URLSearchParams(location.search).get('peer');
    if (initial && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(initial))
      select(initial.toLowerCase());
    function visible() {
      if (!document.hidden) sync();
    }
    window.addEventListener('messages-changed', sync);
    document.addEventListener('visibilitychange', visible);
    const interval = setInterval(visible, 45000);
    return () => {
      clearInterval(interval);
      window.removeEventListener('messages-changed', sync);
      document.removeEventListener('visibilitychange', visible);
    };
  }, []);
  useEffect(() => {
    let live = true;
    request<Thread[]>(url)
      .then((list) => {
        if (!live) return;
        inbox(list);
        if (!id && list.length && innerWidth > 740) select(list[0].id);
      })
      .catch(() => {
        if (live) warn('Không tải được hộp thư.');
      });
    if (id)
      request<Room>(url + '/' + id)
        .then(async (r) => {
          // Revalidate earlier pages too, including removed messages and reply excerpts.
          while (
            live &&
            r.more &&
            (r.items.length < loaded.current ||
              (target.current &&
                BigInt(r.items[0].id) > BigInt(target.current)))
          ) {
            const page = await request<History>(
              url + '/' + id + '?before=' + r.items[0].id,
            );
            r.items = [...page.items, ...r.items];
            r.more = page.more;
          }
          if (live) show(r);
        })
        .catch(() => {
          if (live) {
            show(undefined);
            warn(
              'Không mở được cuộc trò chuyện. Hãy kiểm tra hồ sơ công khai của bạn học.',
            );
          }
        });
    return () => {
      live = false;
    };
  }, [id, revision]);
  useLayoutEffect(() => {
    const el = stream.current;
    if (!el || !active) return;
    if (target.current) {
      const row = el.querySelector<HTMLElement>(
        '[data-mid="' + target.current + '"]',
      );
      target.current = '';
      if (!row) warn('Tin nhắn không còn khả dụng.');
      else {
        el.scrollTop +=
          row.getBoundingClientRect().top -
          el.getBoundingClientRect().top -
          el.clientHeight / 2 +
          row.clientHeight / 2;
        row.animate(
          [{ backgroundColor: '#ffedb5' }, { backgroundColor: 'transparent' }],
          { duration: 2200 },
        );
      }
      return;
    }
    if (height.current) {
      el.scrollTop += el.scrollHeight - height.current;
      height.current = 0;
    } else if (stick.current) el.scrollTop = el.scrollHeight;
  }, [active]);
  useEffect(() => {
    if (!active || document.hidden) return;
    const last = active.items
      .filter((m) => !m.own && !m.recalled && !m.read)
      .at(-1);
    if (last)
      request(url + '/' + id + '/read', 'PUT', { through: last.id }).catch(() =>
        warn('Không cập nhật được trạng thái đã đọc.'),
      );
  }, [active, id]);
  useEffect(() => {
    if (!modal) {
      dialog.current?.close();
      return;
    }
    dialog.current?.showModal();
    if (modal !== 'new') return;
    let live = true;
    const t = setTimeout(
      () =>
        request<{ items: Peer[] }>(
          'me/follows/discover?q=' +
            encodeURIComponent(term) +
            '&level=0&tier=0&follow=0&sort=0&page=1',
        )
          .then((r) => {
            if (live) results(r.items);
          })
          .catch(() => {
            if (live) {
              results([]);
              warn('Không tải được danh sách học viên.');
            }
          }),
      180,
    );
    return () => {
      clearTimeout(t);
      live = false;
    };
  }, [modal, term]);
  async function more() {
    if (!active || older) return;
    const before = active.items[0].id;
    loading(true);
    try {
      const r = await request<History>(url + '/' + id + '?before=' + before);
      if (stream.current === null) return;
      if (stream.current.dataset.peer === id)
        height.current = stream.current.scrollHeight;
      show((prev) =>
        prev?.peer.id === id && prev.items[0]?.id === before
          ? { ...prev, items: [...r.items, ...prev.items], more: r.more }
          : prev,
      );
    } catch {
      warn('Không tải được tin cũ.');
    } finally {
      loading(false);
    }
  }
  async function send(lesson?: string) {
    const body = drafts[id]?.trim();
    if (!id || busy || (!body && !lesson)) return;
    signal(false);
    sending(true);
    warn('');
    pop(false);
    open('');
    try {
      await request(url + '/' + id, 'POST', {
        ...(lesson ? { lesson } : { body }),
        reply: reply?.id,
      });
      replyTo('');
      if (!lesson) draft((all) => ({ ...all, [id]: '' }));
      stick.current = true;
      sync();
    } catch {
      warn('Không gửi được tin nhắn. Vui lòng thử lại.');
    } finally {
      sending(false);
    }
  }
  function compose() {
    find('');
    results(undefined);
    open('new');
  }
  const rows = threads?.filter(
    (t) => (!only || t.unread) && normalize(t.name).includes(normalize(filter)),
  );
  const total = threads?.reduce((s, t) => s + t.unread, 0) || 0;
  const shared =
    active?.lessons.filter((l) =>
      active.items.some((m) => m.lesson === l.id),
    ) || [];
  function lessonLink(l: Lesson) {
    return (
      <a
        className="resource"
        key={l.id}
        href={'/learn/' + l.course_id + '?lesson=' + l.id}
      >
        <img src="/home/listening.webp" alt="" />
        <div>
          <small>{l.course.title}</small>
          {l.title}
        </div>
        {icon('right')}
      </a>
    );
  }
  const details = peer && active && (
    <>
      {avatar(peer)}
      <h2>{peer.name}</h2>
      {peer.title && (
        <div className="pill">
          {icon('crown', 15)}
          {peer.title} · Cấp {peer.level}
        </div>
      )}
      <a
        className="wide"
        style={{ display: 'block', marginTop: 10 }}
        href={'/learning-profile/' + id}
      >
        Xem hồ sơ
      </a>
      <div className="safetyLinks54">
        <button
          onClick={() => {
            open('');
            manage({ kind: 'mute', peer, active: !active.muted });
          }}
        >
          {icon(active.muted ? 'bell' : 'mute')}
          {active.muted ? 'Bật thông báo' : 'Tắt thông báo'}
        </button>
        <button
          onClick={() => {
            open('');
            manage({ kind: 'report', peer });
          }}
        >
          {icon('flag')}Báo cáo vi phạm
        </button>
        <button
          className="danger54"
          onClick={() => {
            open('');
            manage({ kind: 'block', peer, active: !active.blocked });
          }}
        >
          {icon('block')}
          {active.blocked ? 'Bỏ chặn học viên' : 'Chặn học viên'}
        </button>
      </div>
      <h3>Thông tin học tập</h3>
      {peer.goal && (
        <div className="group fact">
          <span className="round">{icon('goal')}</span>
          <div>
            <small>Cùng mục tiêu</small>
            {
              {
                ielts: 'IELTS',
                toeic: 'TOEIC',
                work: 'Công việc',
                academic: 'Học thuật',
                conversation: 'Giao tiếp',
              }[peer.goal]
            }
          </div>
        </div>
      )}
      {peer.english && (
        <div className="group fact">
          <span className="round">{icon('level')}</span>
          <div>
            <small>Cùng trình độ</small>
            {peer.english}
          </div>
        </div>
      )}
      <div className="group fact">
        <span className="round">{icon('book')}</span>
        <div>
          <small>Khóa học chung</small>
          {!active.sharing
            ? 'Chưa chia sẻ'
            : Array.from(
                new Set(active.lessons.map((l) => l.course.title)),
              ).join(', ') || 'Chưa có khóa học chung'}
        </div>
      </div>
      <h3>Kho trò chuyện</h3>
      <div className="links53">
        <button onClick={() => libraryTab('pins')}>
          {icon('pin')}Tin đã ghim
        </button>
        <button onClick={() => libraryTab('images')}>
          {icon('gallery')}Ảnh đã chia sẻ
        </button>
        <button onClick={() => libraryTab('files')}>
          {icon('clip')}Tệp và âm thanh
        </button>
      </div>
      <h3>Bài học đã chia sẻ</h3>
      {shared.length ? (
        shared.map(lessonLink)
      ) : (
        <p className="sub">Chưa có bài học trong các tin đã tải.</p>
      )}
      <p className="note">
        Hãy tôn trọng bạn học và giữ kín thông tin cá nhân khi trò chuyện.
      </p>
    </>
  );
  return (
    <div id="messages49" className={(id ? 'chat ' : '') + (hide ? 'hide' : '')}>
      <div className="crumb">
        <a href="/learning-profile">Hồ sơ học tập</a>
        {icon('right')}
        <b>Tin nhắn</b>
      </div>
      {error && (
        <div role="alert" className="danger">
          {error}{' '}
          <button
            onClick={() => {
              warn('');
              sync();
            }}
          >
            Thử lại
          </button>
        </div>
      )}
      {safety && (
        <ChatSafety view={safety} close={() => manage(undefined)} sync={sync} />
      )}
      <div className="layout49">
        <aside>
          <div className="chatRow">
            <h1>
              Tin nhắn {!!total && <span className="count">{total}</span>}
            </h1>
            <button
              className="round"
              title="Quyền riêng tư tin nhắn"
              onClick={() => manage({ kind: 'settings' })}
            >
              {icon('shield')}
            </button>
            <button
              className="round solid"
              onClick={compose}
              title="Tin nhắn mới"
            >
              {icon('edit')}
            </button>
          </div>
          <a className="group" href="/messages/groups">{icon("users")} Nhóm học tập →</a>
          <label className="group search">
            {icon('search')}
            <input
              type="search"
              value={filter}
              onChange={(e) => search(e.target.value)}
              placeholder="Tìm cuộc trò chuyện"
            />
          </label>
          <div className="group">
            {['Tất cả', 'Chưa đọc'].map((s, i) => (
              <button
                key={s}
                className={'tab ' + (only === !!i ? 'active' : '')}
                onClick={() => unread(!!i)}
              >
                {s}
              </button>
            ))}
          </div>
          {!rows ? (
            <p>Đang tải…</p>
          ) : !rows.length ? (
            <p className="note">Không có cuộc trò chuyện phù hợp.</p>
          ) : (
            rows.map((t) => (
              <button
                key={t.id}
                className={
                  'friend group ' +
                  (t.id === id ? 'current ' : '') +
                  (t.unread ? 'unread' : '')
                }
                onClick={() => choose(t.id)}
              >
                {avatar(t)}
                <div className="grow">
                  <div className="chatRow">
                    <b className="clip">{t.name}</b>
                    {(t.muted || t.restricted) && (
                      <span
                        className="muted54"
                        title={
                          t.restricted
                            ? 'Không thể liên lạc'
                            : 'Đã tắt thông báo'
                        }
                      >
                        {icon(t.restricted ? 'block' : 'mute', 15)}
                      </span>
                    )}
                    <time>
                      {day(t.at) === day(new Date().toISOString())
                        ? time(t.at)
                        : day(t.at)}
                    </time>
                  </div>
                  <div className="chatRow">
                    <span className="clip sub">
                      {t.own ? 'Bạn: ' : ''}
                      {t.preview ?? 'Đã chia sẻ bài học'}
                    </span>
                    {!!t.unread && <span className="count">{t.unread}</span>}
                  </div>
                </div>
              </button>
            ))
          )}
        </aside>
        <article>
          {!peer || !active ? (
            <div style={{ margin: 'auto', textAlign: 'center' }}>
              {id && !error ? (
                'Đang tải…'
              ) : (
                <>
                  <h2>Bắt đầu trò chuyện</h2>
                  <br />
                  <button className="wide" onClick={compose}>
                    Chọn bạn học
                  </button>
                  {id && <button onClick={() => choose('')}>Quay lại</button>}
                </>
              )}
            </div>
          ) : (
            <>
              <div className="group top">
                <button
                  className="round back"
                  onClick={() => choose('')}
                  title="Quay lại"
                >
                  {icon('back')}
                </button>
                {avatar(peer)}
                <div className="grow">
                  <strong>{peer.name}</strong>
                  <div className={'sub ' + (peer.online ? 'green' : '')}>
                    {active.restricted ? (
                      'Không thể liên lạc'
                    ) : typing ? (
                      <span role="status" className="typing50">
                        Đang nhập<span>•••</span>
                      </span>
                    ) : peer.online ? (
                      'Đang hoạt động'
                    ) : (
                      'Học viên LingoStep'
                    )}
                  </div>
                </div>
                <button
                  className="round"
                  title="Tìm trong cuộc trò chuyện"
                  onClick={() => libraryTab('search')}
                >
                  {icon('search', 19)}
                </button>
                <button
                  className="round"
                  title="Thông tin"
                  onClick={() =>
                    innerWidth > 1090 ? toggle(!hide) : open('info')
                  }
                >
                  {icon('info', 20)}
                </button>
              </div>
              {active.pin && (
                <div className="pinned53">
                  <button onClick={() => jump(active.pin!.id)}>
                    {icon('pin')}
                    <span className="clip">{active.pin.label}</span>
                  </button>
                  <button onClick={() => libraryTab('pins')}>
                    Tin đã ghim {icon('right', 13)}
                  </button>
                </div>
              )}
              {library && (
                <ChatLibrary
                  key={id}
                  peer={peer}
                  tab={library}
                  close={() => browse(undefined)}
                  jump={jump}
                  revision={revision}
                  sync={sync}
                />
              )}
              <div
                className="stream"
                ref={stream}
                data-peer={id}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  stick.current =
                    el.scrollHeight - el.scrollTop - el.clientHeight < 60;
                }}
              >
                {active.more && (
                  <button className="wide" disabled={older} onClick={more}>
                    Xem tin trước
                  </button>
                )}
                {!active.items.length && (
                  <p className="day">Gửi lời chào đến {peer.name}</p>
                )}
                {active.items.map((m, i) => {
                  const lesson = active.lessons.find((l) => l.id === m.lesson);
                  return (
                    <div data-mid={m.id} key={m.id}>
                      {(!i || day(active.items[i - 1].at) !== day(m.at)) && (
                        <span className="day">
                          {day(m.at) === day(new Date().toISOString())
                            ? 'Hôm nay'
                            : day(m.at)}
                        </span>
                      )}
                      <div className={'msg ' + (m.own ? 'own' : '')}>
                        {!m.own && avatar(peer)}
                        <div>
                          {m.reply && (
                            <div className="quote52">
                              <b>{m.reply.own ? 'Bạn' : peer.name}</b>
                              <span>
                                {m.reply.text ?? 'Tin nhắn không còn khả dụng'}
                              </span>
                            </div>
                          )}
                          {m.recalled ? (
                            <div className="removed52">Tin nhắn đã thu hồi</div>
                          ) : m.file ? (
                            <Attachment
                              file={m.file}
                              id={m.id}
                              loaded={() => {
                                if (stick.current && stream.current)
                                  stream.current.scrollTop =
                                    stream.current.scrollHeight;
                              }}
                            />
                          ) : lesson ? (
                            lessonLink(lesson)
                          ) : (
                            <div className="bubble">
                              {m.body ?? 'Bài học không còn khả dụng'}
                            </div>
                          )}
                          <div className="meta52">
                            <time>
                              {time(m.at)}{' '}
                              {m.own && !m.recalled && (
                                <span
                                  title={m.read ? 'Đã đọc' : 'Đã gửi'}
                                  className="green"
                                >
                                  {icon(m.read ? 'read' : 'check', 15)}
                                </span>
                              )}
                            </time>
                            <MessageActions
                              canSend={active.canSend}
                              report={() =>
                                manage({ kind: 'report', peer, message: m.id })
                              }
                              message={m}
                              peer={peer}
                              answer={answer}
                              sync={sync}
                              warn={warn}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              {!active.canSend ? (
                <p className="note">
                  {active.blocked ? (
                    <button
                      onClick={() =>
                        manage({ kind: 'block', peer, active: false })
                      }
                    >
                      Bạn đã chặn học viên này. Bỏ chặn
                    </button>
                  ) : !active.publicProfile ? (
                    <>
                      Để gửi và nhận tin, hãy{' '}
                      <a href="/learning-profile/me">bật hồ sơ công khai</a>.
                    </>
                  ) : (
                    'Hiện bạn không thể nhắn tin cho học viên này.'
                  )}
                </p>
              ) : (
                <div className="composer49">
                  {reply && (
                    <div className="reply52">
                      <div className="quote52">
                        <b>Trả lời {reply.own ? 'chính bạn' : peer.name}</b>
                        <span>
                          {reply.body ?? reply.file?.name ?? 'Bài học'}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="round"
                        title="Hủy trả lời"
                        onClick={() => replyTo('')}
                      >
                        {icon('x')}
                      </button>
                    </div>
                  )}
                  {emoji && (
                    <div className="pop">
                      {Array.from('😊😂😍👍👏🎉❤️'.replace('️', '')).map((x) => (
                        <button
                          key={x}
                          onClick={() => {
                            draft((d) => ({
                              ...d,
                              [id]: ((d[id] || '') + x).slice(0, 2000),
                            }));
                            pop(false);
                            input.current?.focus();
                          }}
                        >
                          {x}
                        </button>
                      ))}
                    </div>
                  )}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void send();
                    }}
                  >
                    <UploadTools
                      reply={reply?.id}
                      key={id}
                      peer={id}
                      name={peer.name}
                      lesson={() => open('share')}
                      sent={() => {
                        replyTo('');
                        stick.current = true;
                        sync();
                      }}
                    />
                    <input
                      ref={input}
                      maxLength={2000}
                      readOnly={busy}
                      value={drafts[id] || ''}
                      placeholder="Nhập tin nhắn…"
                      onBlur={() => signal(false)}
                      onChange={(e) => {
                        signal(!!e.target.value.trim());
                        draft({ ...drafts, [id]: e.target.value });
                      }}
                    />
                    <button
                      type="button"
                      title="Biểu cảm"
                      className="round"
                      onClick={() => pop(!emoji)}
                    >
                      {icon('smile', 20)}
                    </button>
                    <button disabled={busy} className="round send" title="Gửi">
                      {icon('send', 20)}
                    </button>
                  </form>
                </div>
              )}{' '}
            </>
          )}
        </article>
        <section className="side49">
          {details || <p>Chọn bạn học để xem hồ sơ.</p>}
        </section>
      </div>
      <dialog ref={dialog} onClose={() => open('')}>
        <div className="chatRow">
          <h2>
            {modal === 'new'
              ? 'Chọn bạn học'
              : modal === 'info'
                ? 'Hồ sơ học viên'
                : 'Chia sẻ bài học'}
          </h2>
          <button title="Đóng" className="round" onClick={() => open('')}>
            {icon('x')}
          </button>
        </div>
        <div id="content">
          {modal === 'new' ? (
            <>
              <label className="search group">
                {icon('search')}
                <input
                  placeholder="Tìm học viên công khai"
                  maxLength={100}
                  value={term}
                  onChange={(e) => find(e.target.value)}
                />
              </label>
              {!people
                ? 'Đang tải…'
                : !people.length
                  ? 'Không tìm thấy học viên.'
                  : people.map((p) => (
                      <button
                        key={p.id}
                        className="friend group"
                        onClick={() => choose(p.id)}
                      >
                        {avatar(p)}
                        {p.name}
                      </button>
                    ))}
            </>
          ) : modal === 'info' ? (
            <div className="center">{details}</div>
          ) : active?.lessons.length ? (
            <>
              <p>Chọn bài học để gửi cho {peer?.name}</p>
              {active.lessons.map((l) => (
                <button
                  className="wide choice49"
                  key={l.id}
                  disabled={busy}
                  onClick={() => send(l.id)}
                >
                  {l.course.title} · {l.title}
                </button>
              ))}
            </>
          ) : (
            <p>
              Chỉ chia sẻ được bài học chung khi cả hai bật chia sẻ trong mục
              Gợi ý bạn học.
            </p>
          )}
        </div>
      </dialog>
    </div>
  );
}
