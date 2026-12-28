import { useEffect, useRef, useState } from 'react';
import { request } from '../student/client';
import { Icon } from '../student/icons';
import './follows.css';

type Person = { id: string; name: string; avatar: string | null; visible: boolean; following: boolean };
type List = { followers: number; following: number; page: number; pages: number; items: Person[] };

export function FollowButton({ id, following, refresh }: {
  id: string; following: boolean; refresh?: () => void;
}) {
  const [active, setActive] = useState(following);
  const [saving, busy] = useState(false);
  const [error, warn] = useState('');
  useEffect(() => { setActive(following); }, [following]);
  async function change() {
    if (saving) return;
    busy(true);
    warn('');
    try {
      const result = await request<{ following: boolean }>('me/follows/' + id, active ? 'DELETE' : 'PUT');
      setActive(result.following);
      refresh?.();
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Không lưu được thay đổi.');
    } finally { busy(false); }
  }
  return <div className="followAction43">
    <button type="button" className="follow43" onClick={change} disabled={saving} aria-pressed={active}>
      <Icon name={active ? 'check' : 'add43'} size={17} />
      {saving ? 'Đang lưu…' : active ? 'Bỏ theo dõi' : 'Theo dõi'}
    </button>
    {error && <small role="alert">{error}</small>}
  </div>;
}

export function FollowList() {
  const [tab, select] = useState<'followers' | 'following'>('followers');
  const [page, go] = useState(1);
  const [data, show] = useState<List>();
  const [version, reload] = useState(0);
  const [error, warn] = useState('');
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    function sync() { reload(n => n+1); }
    function jump() {
      if (location.hash === '#followers') {
        select('followers');
        go(1);
        ref.current?.scrollIntoView();
      }
    }
    jump();
    window.addEventListener('hashchange', jump);
    window.addEventListener('notifications-changed', sync);
    return () => {
      window.removeEventListener('notifications-changed', sync);
      window.removeEventListener('hashchange', jump);
    };
  }, []);
  useEffect(() => {
    let live = true;
    request<List>('me/follows?tab=' + tab + '&page=' + page)
      .then(result => {
        if (!live) return;
        show(result);
        go(result.page);
        warn('');
      }).catch(e => { if (live) warn(e.message); });
    return () => { live = false; };
  }, [tab, page, version]);

  function navigate(target: typeof tab, n: number) {
    if (target === tab && n === page) return;
    show(undefined);
    warn('');
    select(target);
    go(n);
  }
  return <section id="followers" className="box" ref={ref}>
    <div className="head43">
      <h2>Kết nối học tập</h2>
      <a href="/learning-profile/discover">Khám phá học viên →</a>
      <a href="/learning-profile/feed">Bảng tin học tập →</a>
      <div className="tabs43">
        {(['followers','following'] as const).map(key =>
          <button key={key} aria-pressed={tab === key} onClick={() => navigate(key,1)}>
            {key === 'followers' ? 'Người theo dõi' : 'Đang theo dõi'} {data && '(' + data[key] + ')'}
          </button>)}
      </div>
    </div>
    {error ? <p role="alert">{error} <button onClick={() => reload(n=>n+1)}>Thử lại</button></p>
      : !data ? <p role="status">Đang tải…</p>
      : !data.items.length ? <p>{tab === 'followers' ? 'Bạn chưa có người theo dõi.' : 'Bạn chưa theo dõi học viên nào.'} <a href="/flashcards/leaderboard">Xem bảng xếp hạng →</a></p>
      : <div className="people43">
        {data.items.map(person => <div className="person43" key={person.id}>
          {person.avatar ? <img src={person.avatar} referrerPolicy="no-referrer" alt="" /> :
            <b>{person.name.trim().split(/\s+/).slice(-2).map(w => w[0]).join('').toUpperCase()}</b>}
          <div className="name43">
            {person.visible ? <a href={'/learning-profile/'+person.id}>{person.name}</a> : person.name}
            <small>{!person.visible ? 'Hồ sơ riêng tư' : tab === 'followers' && person.following ? 'Theo dõi lẫn nhau' : 'Học viên LingoStep'}</small>
          </div>
          {(person.visible || person.following) && <FollowButton id={person.id} following={person.following} refresh={()=>reload(n=>n+1)} />}
        </div>)}
      </div>}
    {data && data.pages > 1 && <div className="tabs43">
      <button disabled={page<=1} onClick={()=>navigate(tab,page-1)}>Trước</button>
      {page} / {data.pages}
      <button disabled={page>=data.pages} onClick={()=>navigate(tab,page+1)}>Sau</button>
    </div>}
  </section>;
}
