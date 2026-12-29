'use client';
import { useEffect, useRef, useState } from 'react';
import { Header } from '../home/header';
import { Footer } from '../home/footer';
import { Panel } from '../home/panel';
import { policies } from '../home/policies';
import { StudentDialog } from '../student/dialog';
import type { Account } from '../student/client';
import '../student/student.css';
import '../courses/courses.css';

import { discussionUrl, loadAccount, request } from '../student/client';
import { Mark, down } from '../courses/catalog';

import '../my-courses/my.css';
import './feed.css';
type Notice = {
  data?: { group_id?:string; owner?: string; key?: string; course_id?: string; lesson_id?: string; attempt_id?: string };
  id: string;
  type: string;
  title: string;
  body: string;
  created_at: string;
  read_at: string | null;
};
type Page = { items: Notice[]; total: number };
const tabs = ['Tất cả', 'Chưa đọc', 'Đã đọc'],
  sorts = ['Mới nhất', 'Cũ nhất'];
const categories: Record<string, [string, string, string, string, string]> = {
  feed_cheer: [
    '#995100', '#fff0d0',
    'M3 21 8 7l9 9zM7 12l5 5M5 16l3 3M12 8q3-1 2-5M16 10l5-5M17 13q3-2 5 0M19 2v1M21 17h1M9 2v1',
    'Hồ sơ học tập', '/learning-profile',
  ],
  learner_follow: [
    '#006a54', '#dbf6ec', 'M15 21v-2a6 6 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M19 8v6m-3-3h6',
    'Xem người theo dõi', '/learning-profile#followers',
  ],
  learner_title: [
    '#805007', '#fff0ce', 'M2 5l6 5 4-8 4 8 6-5-2 12H4zM5 21h14',
    'Xem danh hiệu', '/learning-profile#titles',
  ],
  flashcard_badge: [
    '#995100', '#fff0d0',
    'M5 4h14v5a7 7 0 0 1-14 0zM5 6H2q0 7 5 7m12-7h3q0 7-5 7M12 16v5m-5 0h10',
    'Xem huy hiệu', '/flashcards/achievements',
  ],
  flashcards_due: [
    '#6545cd',
    '#ede7ff',
    'M8 5h13v16H8zM5 17H3V2h12M11 10h7m-7 5h4',
    'Ôn Flashcard',
    '/flashcards/practice',
  ],
  flashcards_streak: [
    '#a54b09',
    '#fff0dd',
    'M12 3a9 9 0 1 0 .01 0M12 7v5l3 2',
    'Giữ chuỗi học',
    '/flashcards/goal',
  ],
  credential_anchored: [
    '#a85a05',
    '#ffedc2',
    'M19 9a7 7 0 1 1-14 0 7 7 0 0 1 14 0M7 14l-1 8 6-3 6 3-1-8M9 9l2 2 4-4',
    'Xem chứng chỉ',
    '/my-certificates',
  ],
  course_update: [
    '#007c63',
    '#c5f1e2',
    'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5Q16 3 12 6v14',
    'Khóa học của tôi',
    '/my-courses',
  ],
  test_result: [
    '#2563ba',
    '#e0edff',
    'M4 21V4h5m6 0h5v17H4M9 2h6v5H9zM8 14l3 3 5-6',
    'Xem lịch sử làm bài',
    '/attempts/history',
  ],
};
function category(n: Notice) {
  const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  const data = n.data;
  if(n.type==='group_study'&&data?.group_id&&uuid.test(data.group_id))return [...categories.course_update.slice(0,3),'Xem lịch học','/messages/groups?group='+data.group_id+'&study=1']
  const thread = discussionUrl(n);
  if (thread) return ['#006a54','#dbf6ec','M4 4h16v13h-9l-6 4v-4H4zM8 9h8m-8 4h5','Xem thảo luận',thread];
  if (n.type === 'course_enrolled') return categories.course_update;
  if (
    n.type === 'course_update' &&
    data?.course_id &&
    data.lesson_id &&
    uuid.test(data.course_id) &&
    uuid.test(data.lesson_id)
  ) {
    return [
      ...categories.course_update.slice(0, 3),
      'Mở bài học',
      '/learn/' + data.course_id + '?lesson=' + data.lesson_id,
    ];
  }
  if (n.type === 'test_submitted') return categories.test_result;
  if (
    n.type === 'test_result' &&
    data?.attempt_id &&
    uuid.test(data.attempt_id)
  ) {
    return [
      ...categories.test_result.slice(0, 3),
      'Xem kết quả',
      '/attempts/' + data.attempt_id + '/result',
    ];
  }
  if (n.type === 'credential_issued') return categories.credential_anchored;
  if (n.type === 'credential_revoked')
    return [
      '#b43c32',
      '#ffe5df',
      categories.credential_anchored[2],
      'Xem chứng chỉ',
      '/my-certificates',
    ];

  return Object.hasOwn(categories, n.type)
    ? categories[n.type]
    : ['#007c63', '#c5f1e2', 'M12 3a9 9 0 1 0 .01 0M12 11v6M12 7v1', '', ''];
}
function Symbol19({ item }: { item: Notice }) {
  const [color, background, d] = category(item);
  return (
    <span className="ico19" style={{ color, background }}>
      <Mark d={d} />
    </span>
  );
}
function day(iso: string, now: number) {
  const today = new Date(now),
    yesterday = new Date(now);
  yesterday.setDate(today.getDate() - 1);
  const date = new Date(iso).toDateString();
  return date === today.toDateString()
    ? 0
    : date === yesterday.toDateString()
      ? 1
      : 2;
}
function time(iso: string, now: number) {
  const d = new Date(iso),
    ago = Math.max(0, Math.floor((now - d.getTime()) / 60000));
  switch (day(iso, now)) {
    case 0:
      return ago < 1
        ? 'Vừa xong'
        : ago < 60
          ? ago + ' phút trước'
          : Math.floor(ago / 60) + ' giờ trước';
    case 1:
      return d.toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      });
    default:
      return d.toLocaleDateString('vi-VN');
  }
}
function Detail({
  item,
  close,
  error,
}: {
  item: Notice;
  close: () => void;
  error: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const [, , , label, url] = category(item);
  return (
    <dialog id="view19" ref={dialog} onClose={close} aria-labelledby="title19">
      <button
        className="x19"
        onClick={() => dialog.current?.close()}
        aria-label="Đóng"
      >
        ×
      </button>
      <Symbol19 item={item} />
      <h2 id="title19">{item.title}</h2>
      <small>{new Date(item.created_at).toLocaleString('vi-VN')}</small>
      <p>{item.body}</p>
      {error && (
        <p role="alert" className="warn19">
          {error}
        </p>
      )}
      {url && (
        <a className="green6" href={url}>
          {label} →
        </a>
      )}
    </dialog>
  );
}
export default function Feed() {
  const [user, setUser] = useState<Account | null>(null),
    [panel, setPanel] = useState(''),
    [cards, setCards] = useState<Notice[]>([]),
    [type, choose] = useState(0),
    [search, query] = useState(''),
    [order, sort] = useState(0),
    [loading, wait] = useState(true),
    [error, warn] = useState(''),
    [busy, setBusy] = useState(false),
    [failure, fail] = useState(''),
    [selected, select] = useState<Notice | null>(null),
    [now, setNow] = useState(0);
  const elapsed = useRef(0),
    details = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    let live = true,
      version = 0;
    async function refresh() {
      const id = ++version;
      try {
        const rows = new Map<string, Notice>();
        for (let page = 1; ; page++) {
          const result = await request<Page>(
            'notifications?limit=100&page=' + page,
          );
          if (!live || version !== id) return;
          for (const row of result.items) rows.set(row.id, row);
          if (!result.items.length || page * 100 >= result.total) break;
        }
        setCards([...rows.values()]);
        warn('');
        setNow(Date.now());
      } catch (e) {
        if (live && version === id)
          warn(e instanceof Error ? e.message : 'Không tải được thông báo.');
      } finally {
        if (live && version === id) wait(false);
      }
    }
    async function start() {
      const account = await loadAccount();
      if (!live) return;
      if (!account) {
        location.replace('/login');
        return;
      }
      setUser(account);
      if (!account.roles.includes('student'))
        throw Error('Trang này dành cho học viên.');
      window.addEventListener('bell-read', refresh);
      window.addEventListener('notifications-changed', refresh);
      await refresh();
    }
    start().catch((e) => {
      if (live) {
        warn(e.message);
        wait(false);
      }
    });
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    function outside(e: Event) {
      if (details.current && !details.current.contains(e.target as Node))
        details.current.open = false;
    }
    document.addEventListener('click', outside);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener('click', outside);
      window.removeEventListener('bell-read', refresh);
      window.removeEventListener('notifications-changed', refresh);
    };
  }, []);
  async function readNotice(item?: Notice) {
    fail('');
    if (item) {
      select(item);
      if (item.read_at) return;
    }
    setBusy(true);
    try {
      const response = await request<{ read_at?: string }>(
        item ? 'notifications/' + item.id + '/read' : 'notifications/read-all',
        'PATCH',
      );
      const stamp = response.read_at || new Date().toISOString();
      setCards((prev) =>
        prev.map((row) =>
          !row.read_at && (!item || row.id === item.id)
            ? { ...row, read_at: stamp }
            : row,
        ),
      );
      window.dispatchEvent(new Event('feed-read'));
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Không thể đánh dấu đã đọc.');
    } finally {
      setBusy(false);
    }
  }
  const student = !!user?.roles.includes('student');
  function open(n: string) {
    if (['login', 'register', 'settings'].includes(n)) location.assign('/' + n);
    else setPanel(n);
  }

  const unread = cards.filter((n) => !n.read_at).length;
  const filtered = cards.filter(
    (n) =>
      (!type || (type === 1 ? !n.read_at : !!n.read_at)) &&
      (n.title + ' ' + n.body)
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  if (order) filtered.reverse();
  const days = ['Hôm nay', 'Hôm qua', 'Trước đó'];
  return (
    <div id={student ? 'student' : undefined}>
      <Header open={open} user={user} settings={student} />
      <main className="wrap mine17 feed19" id="catalog">
        <a href="/">Trang chủ</a>　›　Thông báo của tôi
        <div className="hero6">
          <h1>
            Thông báo <em>của tôi</em>
          </h1>
          Theo dõi lịch ôn tập, kết quả luyện thi và các cập nhật mới.
          <form
            className="find6"
            onSubmit={(e) => {
              e.preventDefault();
            }}
          >
            <Mark d="M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6" />
            <input
              type="search"
              placeholder="Tìm kiếm thông báo..."
              aria-label="Tìm kiếm thông báo"
              value={search}
              onChange={(e) => {
                query(e.target.value);
              }}
            />
            <button className="green6">Tìm kiếm</button>
          </form>
        </div>
        <div
          style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 20 }}
        >
          <a
            href="/notifications/settings"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              color: '#007d61',
              fontWeight: 600,
              fontSize: 14,
            }}
          >
            <Mark d="M3 7h4m6 0h8M3 17h8m6 0h4M13 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M17 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0" />
            Cài đặt thông báo
          </a>
        </div>
        <div className="bar6">
          <div className="tabs6" id="types6">
            {tabs.map((t, i) => (
              <button
                key={t}
                className={type === i ? 'on6' : ''}
                aria-pressed={type === i}
                onClick={() => choose(i)}
              >
                {t}
                <span>{[cards.length, unread, cards.length - unread][i]}</span>
              </button>
            ))}
          </div>
          <div className="tabs6">
            <button
              id="all19"
              disabled={!unread || busy}
              onClick={() => readNotice()}
            >
              <Mark d="M2 12l5 5L18 6M11 15l3 3 9-10" />
              Đọc tất cả
            </button>
            <details
              ref={details}
              onKeyDown={(e) => {
                if (e.key === 'Escape') e.currentTarget.open = false;
              }}
            >
              <summary>
                <Mark d="M3 6h11M3 12h8M3 18h5M18 5v14m-4-4 4 4 4-4" />
                {sorts[order]}
                {down}
              </summary>
              <div>
                {sorts.map((s, i) => (
                  <button
                    key={s}
                    onClick={() => {
                      sort(i);

                      details.current!.open = false;
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </details>
          </div>
        </div>
        <div id="feed19">
          {loading && <p role="status">Đang tải thông báo…</p>}
          {error && (
            <p role="alert">
              {error}{' '}
              <button className="green6" onClick={() => location.reload()}>
                Thử lại
              </button>
            </p>
          )}
          {failure && !selected && (
            <p className="warn19" role="alert">
              {failure}
            </p>
          )}
          {!loading && !error && !filtered.length && (
            <div className="empty17">
              {!cards.length
                ? 'Bạn chưa có thông báo.'
                : type === 1 && !unread
                  ? 'Bạn đã đọc tất cả thông báo.'
                  : 'Không tìm thấy thông báo phù hợp.'}
            </div>
          )}
          {(order ? [2, 1, 0] : [0, 1, 2]).map((i) => {
            const rows = filtered.filter((n) => day(n.created_at, now) === i);
            return rows.length ? (
              <section key={i}>
                <h2 className="day19">
                  {days[i]}
                  <small>{rows.length} thông báo</small>
                </h2>
                {rows.map((n) => (
                  <button
                    key={n.id}
                    disabled={busy}
                    className={'item19' + (!n.read_at ? ' fresh19' : '')}
                    onClick={() => readNotice(n)}
                  >
                    <Symbol19 item={n} />
                    <span>
                      <strong>{n.title}</strong>
                      <span className="copy19">{n.body}</span>
                    </span>
                    <time dateTime={n.created_at}>
                      {time(n.created_at, now)}
                      <Mark d="M9 6l6 6-6 6" />
                    </time>
                  </button>
                ))}
              </section>
            ) : null;
          })}
        </div>
        {selected && (
          <Detail item={selected} close={() => select(null)} error={failure} />
        )}
      </main>
      <Footer student={student} open={open} />
      {panel &&
        (student && user && !Object.hasOwn(policies, panel) ? (
          <StudentDialog
            key={panel}
            name={panel}
            open={open}
            refresh={async () => {}}
            account={user}
            elapsed={elapsed}
          />
        ) : (
          <Panel name={panel} open={open} signedIn={!!user} />
        ))}
    </div>
  );
}
