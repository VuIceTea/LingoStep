import { useEffect, useState } from 'react';
import { Icon } from '../student/icons';
import { request } from '../student/client';
import { TitleBadge, type LearnerTitle } from '../student/learner-title';
import { Medal, info, type Badge } from '../flashcards/medal';
import './public.css';
import { FollowButton } from './follows';

const labels = {
  profile_public: 'Cho phép xem hồ sơ',
  share_avatar: 'Ảnh đại diện',
  share_title: 'Danh hiệu và cấp độ',
  share_stats: 'Thống kê học tập',
  share_badges: 'Huy hiệu nổi bật',
  share_milestones: 'Cột mốc học tập',
  share_courses: 'Khóa học đã hoàn thành trên bảng tin',
};
type Privacy = Record<keyof typeof labels, boolean>;
type Student = {
  following?: boolean; visible: true; name: string; joined: string; avatar?: string;
  title?: Pick<LearnerTitle, 'name' | 'tier'>; level?: number;
  stats?: { xp: number; streak: number; cards: number; attempts: number };
  badges?: Badge['code'][];
  milestones?: { day: string; label: string }[];
};
type View = Student | { visible: false };
const path = 'me/dashboard/privacy';

function Details({ data, id }: { data: Student; id: string }) {
  const stats = data.stats;
  const metrics = stats ? [
    ['bolt42', 'XP tích lũy', stats.xp.toLocaleString('vi-VN'), '#007d61', '#def7eb'],
    ['fire42', 'Chuỗi học', stats.streak + ' ngày', '#d85915', '#fff0df'],
    ['cards', 'Thẻ đã ôn', stats.cards.toLocaleString('vi-VN'), '#7844cd', '#eee6ff'],
    ['chart', 'Lượt thi đã nộp', stats.attempts.toLocaleString('vi-VN'), '#2366bb', '#e3f0ff'],
  ] as const : [];
  const badges = data.badges?.filter(code => Object.hasOwn(info, code));
  return <>
    <section id="identity23">
      {data.avatar ? <img src={data.avatar} alt="" referrerPolicy="no-referrer" /> :
        <b className="initial23">{data.name.trim().split(/\s+/).slice(-2).map(w => w[0]).join('').toUpperCase()}</b>}
      <div>
        {data.title && <TitleBadge title={data.title} level={data.level} />}
        <h2>{data.name}</h2>
        <p>Học viên LingoStep · Tham gia tháng {Number(data.joined.slice(5))}/{data.joined.slice(0,4)}</p>
        {typeof data.following === 'boolean' && <a href={'/messages?peer='+id}>Nhắn tin</a>}
        {typeof data.following === 'boolean' && <FollowButton id={id} following={data.following} />}
      </div>
    </section>
    {stats && <div className="stats23">
      {metrics.map(([icon,label,n,color,background]) => <div className="metric42" key={icon}>
        <i style={{color,background}}><Icon name={icon} size={24} /></i>
        <span><b>{n}</b>{label}</span>
      </div>)}
    </div>}
    {(badges || data.milestones) && <div className="features42">
      {badges && <article className="box">
        <h2>Huy hiệu nổi bật</h2>
        {!badges.length && <p>Chưa có huy hiệu.</p>}
        <div className="medals42">{badges.map(code => <div key={code}>
          <Medal code={code} />{info[code].title}
        </div>)}</div>
      </article>}
      {data.milestones && <article className="box">
        <h2>Cột mốc học tập</h2>
        {!data.milestones.length && <p>Chưa có cột mốc nào.</p>}
        {data.milestones.map(m => <div className="event42" key={m.label}>
          <Icon name="done42" /><div>{m.label}<small>{new Date(m.day).toLocaleDateString('vi-VN',{dateStyle:'long',timeZone:'UTC'})}</small></div>
        </div>)}
      </article>}
    </div>}
  </>;
}

export function PublicProfile({ id }: { id: string }) {
  const owner = id === 'me';
  const [view, setView] = useState<View>();
  const [prefs, setPrefs] = useState<Privacy>();
  const [draft, edit] = useState<Privacy>();
  const [saving, busy] = useState(false);
  const [error, fail] = useState('');
  const [message, notify] = useState('');
  const [version, reload] = useState(0);
  useEffect(() => {
    let live = true;
    Promise.all([
      request<View>('me/dashboard/public/' + id),
      owner ? request<Privacy>(path) : undefined,
    ]).then(([profile, settings]) => {
      if (live) { setView(profile); setPrefs(settings); }
    }).catch(e => { if (live) fail(e.message); });
    return () => { live = false; };
  }, [id, owner, version]);

  async function save() {
    if (!draft || saving) return;
    busy(true);
    fail('');
    try {
      await request(path, 'PUT', draft);
      setView(undefined);
      setPrefs(undefined);
      edit(undefined);
      notify('Đã lưu quyền riêng tư.');
      reload(n => n + 1);
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Không lưu được cài đặt.');
    } finally { busy(false); }
  }

  function toggle(key: keyof Privacy) {
    if (!draft) return null;
    return <label key={key}>
      <span>{labels[key]}{key === 'profile_public' && <small>Học viên đã đăng nhập có thể mở hồ sơ từ bảng xếp hạng.</small>}</span>
      <input type="checkbox" role="switch" checked={draft[key]} disabled={saving}
        onChange={e => edit({...draft, [key]: e.target.checked})} />
    </label>;
  }

  return <div id="public42">
    <div className="welcome">
      <h1>{draft ? <>Quyền <span>riêng tư</span></> : <>Hồ sơ <span>công khai</span></>}</h1>
      {!draft && (owner ? <button disabled={!prefs} onClick={() => { edit(prefs); notify(''); }}>
        <Icon name="shield42" /> Quyền riêng tư
      </button> : <a href="/flashcards/leaderboard">← Bảng xếp hạng</a>)}
    </div>
    {message && <p role="status">{message}</p>}
    {error && <p role="alert">{error} {!draft && <button onClick={() => { fail(''); reload(n=>n+1); }}>Thử lại</button>}</p>}
    {draft ? <section className="box privacy42">
      {toggle('profile_public')}
      <div className="notice42"><Icon name="shield42" /> Email, số điện thoại, điểm thi chi tiết và lịch sử làm bài luôn được ẩn.</div>
      {draft.profile_public && <>
        <h2>Thông tin được chia sẻ</h2>
        {(Object.keys(labels) as (keyof Privacy)[]).slice(1).map(toggle)}
      </>}
      <p>Người theo dõi có thể xem lại các hoạt động bạn cho phép chia sẻ, kể cả trước khi họ theo dõi bạn. Tên hiển thị và XP xếp hạng vẫn xuất hiện trên bảng xếp hạng.</p>
      <div className="actions42">
        <button disabled={saving} onClick={() => { edit(undefined); fail(''); }}>Hủy</button>
        <button className="save42" disabled={saving} onClick={save}><Icon name="check" />{saving ? 'Đang lưu…' : 'Lưu và xem hồ sơ'}</button>
      </div>
    </section> : view?.visible ? <Details data={view} id={id} /> : view ? <section className="box private42">
      <Icon name="lock42" size={46} /><h2>Hồ sơ riêng tư</h2>
      <p>{owner ? 'Bạn chưa chia sẻ hồ sơ học tập. Mở Quyền riêng tư để chọn thông tin muốn chia sẻ.' : 'Học viên này chưa chia sẻ hồ sơ học tập.'}</p>
    </section> : !error && <p role="status">Đang tải hồ sơ…</p>}
    {owner && !draft && <div className="actions42"><a href="/learning-profile">← Hồ sơ học tập</a><small>Góc nhìn của học viên khác</small></div>}
  </div>;
}
