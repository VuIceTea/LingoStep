import { useState, useEffect, useRef } from 'react';
import MessageAlerts from './message-alerts';
import { watchNotifications } from './live';
import { Celebration } from '../flashcards/celebration';
import { Icon } from './icons';
import { discussionUrl, request, type Account, type News } from './client';
export function Tools({
  account,
  open,
  logout,
}: {
  account: Account;
  open: (s: string) => void;
  logout: () => void;
}) {
  const [popup, set] = useState(''),
    [news, update] = useState<News>(),
    [error, warn] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const sequence = useRef(0);
  const student = account.roles?.includes('student');
  async function load() {
    const id = ++sequence.current;
    try {
      const data = await request<News>('notifications');
      if (id !== sequence.current) return;
      update(data);
      warn(false);
    } catch {
      if (id === sequence.current) warn(true);
    }
  }
  useEffect(() => {
    const stop = student ? watchNotifications() : undefined;
    void load();
    function sync() {
      void load();
    }
    window.addEventListener('feed-read', sync);
    window.addEventListener('notifications-changed', sync);
    function outside(e: Event) {
      if (!root.current?.contains(e.target as Node)) set('');
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') set('');
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', key);
    return () => {
      stop?.();
      window.removeEventListener('notifications-changed', sync);
      window.removeEventListener('feed-read', sync);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', key);
    };
  }, [student]);
  const name = account.displayName;
  return (
    <div className="tools" ref={root}>
      {student && <MessageAlerts key={'mail-'+account.email} expanded={popup==='messages'} toggle={()=>set(popup==='messages'?'':'messages')}/>}
      {student && <Celebration key={account.email} news={news} />}
      <button
        className="bell"
        aria-label="Thông báo"
        aria-expanded={popup === 'news'}
        onClick={() => {
          if (popup !== 'news') void load();
          set(popup === 'news' ? '' : 'news');
        }}
      >
        <Icon name="bell" size={24} />
        {!!news?.unread && <i />}
      </button>
      <button
        className="avatar"
        aria-label="Menu tài khoản"
        aria-expanded={popup === 'profile'}
        onClick={() => set(popup === 'profile' ? '' : 'profile')}
      >
        {account.avatar ? (
          <img
            src={account.avatar}
            alt=""
            style={{ objectPosition: 'center' }}
          />
        ) : (
          <b className="initials">
            {name
              .trim()
              .split(/\s+/)
              .slice(-2)
              .map((n) => n[0])
              .join('')
              .toUpperCase()}
          </b>
        )}
        <span>{name.split(' ').slice(-2).join(' ').slice(0, 15)}</span>
        <Icon name="down" size={16} />
      </button>
      {popup === 'profile' && (
        <div id="profile" className="popup" onClick={() => set('')}>
          <strong>{name}</strong>
          <small>{account.roles?.includes('admin')?'Quản trị viên':'Học viên'}</small>
          {account.roles?.includes('admin')&&<a href="/admin"><Icon name="chart"/> Quản trị</a>}
          {account.roles?.includes('student') && (
            <>
              <a href="/learning-profile">
                <Icon name="chart" /> Hồ sơ học tập
              </a>
              <a href="/messages"><Icon name="book" /> Tin nhắn</a>
              <a href="/learning-profile/feed"><Icon name="book" /> Bảng tin học tập</a>
              <a href="/my-orders"><Icon name="history" /> Đơn hàng của tôi</a>
              <a href="/my-courses">
                <Icon name="book" /> Khóa học của tôi
              </a>
              <a href="/notifications">
                <Icon name="bell" /> Thông báo của tôi
              </a>
              <a href="/my-certificates">
                <Icon name="award" /> Chứng chỉ của tôi
              </a>
            </>
          )}
          <button onClick={() => location.assign('/settings')}>
            <Icon name="sliders" />
            Cài đặt tài khoản
          </button>
          <a href="/#history">
            <Icon name="history" /> Lịch sử luyện thi
          </a>
          <button onClick={logout}>
            <Icon name="power" /> Đăng xuất
          </button>
        </div>
      )}
      {popup === 'news' && (
        <div id="news" className="popup">
          <strong>Thông báo</strong>
          <a href="/notifications">
            <Icon name="bell" /> Xem tất cả thông báo
          </a>
          {!account.emailVerified && (
            <button
              onClick={() => {
                location.assign('/settings');
                set('');
              }}
            >
              <Icon name="mail" />
              Xác minh địa chỉ email
            </button>
          )}
          {error ? (
            <button onClick={load}>Tải lại thông báo</button>
          ) : !news ? (
            <small>Đang tải…</small>
          ) : !news.items.length ? (
            <small>Chưa có thông báo mới.</small>
          ) : (
            news.items.map((n) => (
              <button
                key={n.id}
                onClick={async () => {
                  try {
                    await request('notifications/' + n.id + '/read', 'PATCH');
                    window.dispatchEvent(new Event('bell-read'));
                    const link = discussionUrl(n);
                    if (link) { set(''); location.assign(link); }
                    await load();
                  } catch {
                    warn(true);
                  }
                }}
              >
                <span>
                  {!n.read_at && '● '}
                  {n.title}
                  <small>{n.body}</small>
                </span>
              </button>
            ))
          )}
          {!!news?.unread && (
            <button
              id="read"
              onClick={async () => {
                try {
                  await request('notifications/read-all', 'PATCH');
                  window.dispatchEvent(new Event('bell-read'));
                  await load();
                } catch {
                  warn(true);
                }
              }}
            >
              Đánh dấu tất cả đã đọc
            </button>
          )}
        </div>
      )}
    </div>
  );
}
