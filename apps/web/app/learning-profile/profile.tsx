'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
import { Header } from '../home/header';
import { Footer } from '../home/footer';
import { Panel } from '../home/panel';
import { policies } from '../home/policies';
import { StudentDialog } from '../student/dialog';
import { Week } from '../student/week';
import { Icon } from '../student/icons';
import {
  request,
  loadAccount,
  enterRoom,
  type Account,
  type HomeData,
} from '../student/client';
import '../student/student.css';
import './profile.css';
import Groups from '../messages/groups/groups';
import Messages from '../messages/messages';
import Discovery from './discover/discovery';
import { LearningFeed } from './feed/learning-feed';
import { FollowList } from './follows';
import { PublicProfile } from './public-profile';
import { TitleBadge, type LearnerTitle } from '../student/learner-title';

type Profile = HomeData & {
  level: number;
  title: LearnerTitle;
  selectedTier: number | null;
  titles: (Pick<LearnerTitle, 'tier' | 'name'> & { level: number; unlocked: boolean })[];
  joined: string;
  attempts: number;
  reviewed_cards: number;
  certificates: number;
  activity: { day: string; minutes: number }[];
};
function StudyChart({ activity }: { activity: Profile['activity'] }) {
  const [range, setRange] = useState(7);
  const values = activity.slice(-range),
    total = values.reduce((sum, d) => sum + d.minutes, 0);
  const step = Math.max(
    15,
    Math.ceil(Math.max(...values.map((x) => x.minutes)) / 20) * 5,
  );
  return (
    <section className="box" id="hours23">
      <div className="head23">
        <h2>Thời gian học</h2>
        <div id="range23">
          {[7, 30].map((n) => (
            <button
              key={n}
              className={n === range ? 'chosen' : ''}
              aria-pressed={range === n}
              onClick={() => setRange(n)}
            >
              {n} ngày
            </button>
          ))}
        </div>
      </div>
      <div id="sum23" aria-live="polite">
        <b>
          {Math.floor(total / 60)} giờ {total % 60} phút
        </b>{' '}
        · TB {Math.round(total / range)} phút/ngày
      </div>
      <div id="plot23" className={range === 30 ? 'dense' : ''}>
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="guide" style={{ bottom: 24 + i * 30 }}>
            <span>{i * step}</span>
          </div>
        ))}
        {values.map(({ day, minutes }, i) => {
          const [, month, date] = day.split('-'),
            label = Number(date) + '/' + Number(month),
            height = (minutes * 30) / step;
          return (
            <button
              key={day}
              aria-label={label + ', ' + minutes + ' phút'}
              onClick={(e) => e.currentTarget.focus()}
            >
              <em style={{ bottom: height + 30 }}>
                {label} · {minutes} phút
              </em>
              <i style={{ height }} />
              <small>
                {range === 7 || i % 6 === 0 || i === 29 ? label : ''}
              </small>
            </button>
          );
        })}
      </div>
    </section>
  );
}
const milestones = [
  {
    title: 'Bền bỉ mỗi ngày',
    verb: 'Học',
    unit: 'ngày liên tiếp',
    goals: [7, 14, 30, 60, 100, 180, 365],
    color: '#ff862a',
    bg: '#ffe6be',
  },
  {
    title: 'Chinh phục từ vựng',
    verb: 'Ôn tập',
    unit: 'thẻ Flashcard',
    goals: [10, 50, 100, 300, 500, 1000],
    color: '#7652d6',
    bg: '#e5daff',
  },
  {
    title: 'Vững bước luyện thi',
    verb: 'Hoàn thành',
    unit: 'đề thi',
    goals: [1, 5, 10, 20, 25, 50, 100],
    color: '#009b80',
    bg: '#b4f4dd',
  },
];
function Medal({ index }: { index: number }) {
  const { color, bg } = milestones[index];
  return (
    <svg viewBox="0 0 60 66" aria-hidden="true">
      <path fill={color} d="M13 35L6 63l13-6 6 8 6-24 6 24 6-8 12 6-8-30Z" />
      <circle cx="30" cy="27" r="26" fill={bg} />
      <circle cx="30" cy="27" r="21" fill={color} />
      {index === 0 ? (
        <path
          fill="white"
          d="M30 12l4 10 12 1-9 8 2 11-9-6-9 6 2-11-9-8 12-1Z"
        />
      ) : index === 1 ? (
        <path
          stroke="white"
          strokeWidth="3"
          fill="none"
          d="M30 20Q25 16 18 18v18q7-2 12 2 5-4 12-2V18Q37 16 30 20v18"
        />
      ) : (
        <>
          <path
            fill="white"
            d="M19 17h22v7q0 10-9 11v4h6v3H22v-3h6v-4q-9-1-9-11Z"
          />
          <path
            stroke="white"
            strokeWidth="3"
            fill="none"
            d="M20 21h-5q1 9 9 9m16-9h5q-1 9-9 9"
          />
        </>
      )}
    </svg>
  );
}
function Achievements({ data }: { data: Profile }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, select] = useState(0);
  const items = milestones.map((m, i) => {
    const value = [data.streak, data.reviewed_cards, data.attempts][i];
    const earned = m.goals.filter((g) => g <= value).pop(),
      next = m.goals.find((g) => g > value);
    return { ...m, value, earned, next };
  });
  const item = items[index];
  return (
    <section className="box">
      <div className="head23">
        <h2>Thành tích</h2>
        <a className="link23" href="/my-certificates">
          Chứng chỉ →
        </a>
      </div>
      {items.map((m, i) => (
        <button
          className={'medal23' + (m.earned ? '' : ' upcoming23')}
          key={m.title}
          onClick={() => {
            select(i);
            dialog.current?.showModal();
          }}
        >
          <Medal index={i} />
          <span>
            <b>{m.title}</b>
            <small>
              {m.earned ? m.verb + ' ' + m.earned : m.value + ' / ' + m.next}{' '}
              {m.unit}
            </small>
          </span>
        </button>
      ))}
      <dialog
        ref={dialog}
        className="student-dialog badge23"
        aria-label="Chi tiết thành tích"
      >
        <Medal index={index} />
        <h2>{item.title}</h2>
        <p>
          {item.verb} {item.value} {item.unit}.
        </p>
        <p>
          {item.next
            ? 'Còn ' +
              (item.next - item.value) +
              ' ' +
              (index === 0 ? 'ngày' : item.unit) +
              ' để đạt mốc ' +
              item.next +
              '.'
            : 'Bạn đã đạt mốc cao nhất!'}
        </p>
        <button className="cta" onClick={() => dialog.current?.close()}>
          Đã hiểu
        </button>
      </dialog>
    </section>
  );
}
export default function ProfileView({ publicId, feed = false, groups=false, messages=false, discover=false }: { publicId?: string; feed?: boolean; groups?:boolean; messages?:boolean; discover?:boolean }) {
  const [user, setUser] = useState<Account | null>(null),
    [data, setData] = useState<Profile>(),
    [error, warn] = useState(''),
    [panel, setPanel] = useState('');
  const elapsed = useRef(0),
    sequence = useRef(0);
  const load = useCallback(async () => {
    if (publicId || feed || discover || groups || messages) return;
    const id = ++sequence.current;
    try {
      const profile = await request<Profile>('me/dashboard/profile');
      if (id === sequence.current) {
        setData(profile);
        warn('');
      }
    } catch (e) {
      if (id === sequence.current)
        warn(e instanceof Error ? e.message : 'Không tải được hồ sơ.');
    }
  }, [publicId, feed, discover, groups, messages]);
  useEffect(() => {
    let live = true;
    function refresh() {
      if (!document.hidden) void load();
    }
    loadAccount()
      .then((account) => {
        if (!live) return;
        if (!account) {
          location.replace('/login');
          return;
        }
        setUser(account);
        if (!account.roles.includes('student')) {
          warn('Trang này dành cho học viên.');
          return;
        }
        document.addEventListener('visibilitychange', refresh);
        window.addEventListener('titles-changed', refresh);
        void load();
      })
      .catch(() => {
        if (live) warn('Không tải được tài khoản.');
      });
    return () => {
      live = false;
      sequence.current++;
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('titles-changed', refresh);
    };
  }, [load]);
  const [savingTitle, setSavingTitle] = useState(false);
  const [titleMessage, setTitleMessage] = useState('');
  async function chooseTitle(tier: number | null) {
    if (savingTitle) return;
    setSavingTitle(true);
    setTitleMessage('');
    try {
      const result = await request<Pick<Profile, 'title' | 'selectedTier'>>(
        'me/dashboard/title', 'PUT', { tier },
      );
      sequence.current++;
      setData(previous => previous && { ...previous, ...result });
      setTitleMessage(tier === null ? 'Đã bật tự động chọn danh hiệu.' : 'Đã chọn ' + result.title.name + '.');
    } catch (e) {
      setTitleMessage(e instanceof Error ? e.message : 'Không lưu được danh hiệu.');
    } finally {
      setSavingTitle(false);
    }
  }
  const hasTitles = !!data?.titles;
  useEffect(() => {
    if (hasTitles && location.hash === '#titles') {
      document.getElementById('titles')?.scrollIntoView();
    }
  }, [hasTitles]);
  function open(n: string) {
    if (['login', 'register', 'settings'].includes(n)) location.assign('/' + n);
    else if (!enterRoom(n)) setPanel(n);
  }
  const student = !!user?.roles.includes('student');
  const stats = [
    [
      '#dbf8ed',
      '#008467',
      data?.total_courses,
      'Khóa đã ghi danh',
      '/my-courses',
      'book',
    ],
    [
      '#e3f0ff',
      '#2366bb',
      data?.attempts,
      'Lượt thi đã nộp',
      '/attempts/history',
      'chart',
    ],
    [
      '#eee9ff',
      '#7040ce',
      data?.reviewed_cards,
      'Thẻ đã ôn',
      '/flashcards',
      'cards',
    ],
    [
      '#fff2d6',
      '#aa6100',
      data?.certificates,
      'Chứng chỉ',
      '/my-certificates',
      'award',
    ],
  ] as const;
  return (
    <div id="student">
      <Header open={open} user={user} settings={student} />
      <main id="study23" className="wrap">
        {messages || groups ? (student ? groups ? <Groups/> : <Messages/> : <p role="status">{error || "Đang tải…"}</p>) : discover ? (student ? <Discovery/> : <p role="status">{error || "Đang tải…"}</p>) : feed ? (student ? <LearningFeed /> : <p role="status">{error || "Đang tải bảng tin…"}</p>) : publicId && !error && student ? <PublicProfile key={publicId} id={publicId} /> : publicId ? (
          <p role="status">{error || 'Đang tải hồ sơ…'}</p>
        ) : <>
        <div className="welcome" style={{flexWrap:'wrap',gap:14}}>
          <h1>
            Hồ sơ <span>học tập</span>
          </h1>
          <a href="/learning-profile/me"><Icon name="sliders" /> Hồ sơ công khai và quyền riêng tư</a>
          <a href="/settings">
            <Icon name="edit" /> Chỉnh sửa hồ sơ
          </a>
        </div>
        {error && (
          <p role="alert">
            {error}{' '}
            <button className="cta" onClick={() => location.reload()}>
              Thử lại
            </button>
          </p>
        )}
        {data && user ? (
          <>
            <section id="identity23">
              {user.avatar ? (
                <img src={user.avatar} alt="" />
              ) : (
                <b className="initial23">
                  {user.displayName
                    .trim()
                    .split(/\s+/)
                    .slice(-2)
                    .map((s) => s[0])
                    .join('')
                    .toUpperCase()}
                </b>
              )}
              <div>
                <small>
                  <Icon name="cap" size={17} /> Học viên
                </small>
                <h2>{user.displayName}</h2>
                {data.title && <>
                  <a href="#titles"><TitleBadge title={data.title} level={data.level} /></a>
                  <a className="next39" href="/flashcards/leaderboard">
                    {data.title.next
                      ? 'Mở khóa ' + data.title.next.name + ' ở cấp ' + data.title.next.level
                      : 'Đã đạt danh hiệu cao nhất'} →
                  </a>
                </>}
                <p>
                  <Icon name="date" size={16} />
                  Tham gia từ tháng {Number(data.joined.slice(5, 7))}/
                  {data.joined.slice(0, 4)}
                </p>
              </div>
            </section>
            <div className="stats23">
              {stats.map(([background, color, n, label, url, icon]) => (
                <a href={url} key={label}>
                  <i style={{ background, color }}>
                    <Icon name={icon} size={27} />
                  </i>
                  <span>
                    <b>{n}</b>
                    {label}
                  </span>
                </a>
              ))}
            </div>
            <FollowList />
            {data.titles && <section id="titles" className="box">
              <h2>Bộ sưu tập danh hiệu · {data.titles.filter(t => t.unlocked).length}/{data.titles.length}</h2>
              <div className="mode41">
                <span>{data.selectedTier == null
                  ? 'Tự động dùng danh hiệu cao nhất. Chọn một danh hiệu để giữ khi lên cấp.'
                  : 'Danh hiệu đã chọn sẽ hiển thị trên hồ sơ và bảng xếp hạng.'}</span>
                {data.selectedTier != null && (
                  <button type="button" disabled={savingTitle} onClick={() => chooseTitle(null)}>
                    Dùng danh hiệu cao nhất
                  </button>
                )}
              </div>
              <div role="status">{savingTitle ? 'Đang lưu…' : titleMessage}</div>
              <div className="collection40">
                {data.titles.map(t => (
                  <div key={t.tier} className={t.unlocked ? 'earned40' : 'locked40'}>
                    <TitleBadge title={t} />
                    <b>Cấp {t.level}</b>
                    {t.tier === data.title.tier && <span>✓ Đang sử dụng</span>}
                    {!t.unlocked ? <span>Còn {t.level - data.level} cấp</span>
                      : t.tier !== data.selectedTier && (
                        <button type="button" disabled={savingTitle}
                          aria-label={'Chọn danh hiệu ' + t.name} onClick={() => chooseTitle(t.tier)}>
                          {t.tier === data.title.tier ? 'Giữ danh hiệu' : 'Sử dụng'}
                        </button>
                      )}
                  </div>
                ))}
              </div>
            </section>}
            <div className="grid23">
              <StudyChart activity={data.activity} />
              <Week data={data} edit={() => open('goal')} />
              <section className="box">
                <div className="head23">
                  <h2>Tiến độ khóa học</h2>
                  <a className="link23" href="/my-courses">
                    Xem tất cả →
                  </a>
                </div>
                {!data.recent_courses.length && (
                  <p>
                    Bạn chưa ghi danh khóa học nào.{' '}
                    <a className="link23" href="/courses">
                      Khám phá khóa học →
                    </a>
                  </p>
                )}
                {data.recent_courses.slice(0, 3).map((c) => {
                  const image =
                    c.cover ||
                    (/writing|viết/i.test(c.title)
                      ? 'essay'
                      : /toeic|listening/i.test(c.exam + ' ' + c.title)
                        ? 'listening'
                        : 'foundation');
                  return (
                    <a
                      key={c.course_id}
                      className="studyrow"
                      href={c.total ? '/learn/' + c.course_id : '/my-courses'}
                    >
                      <img src={'/home/' + image + '.webp'} alt="" />
                      <div>
                        <strong>{c.title}</strong>
                        <small>
                          {c.completed}/{c.total} bài học
                        </small>
                        <div className="meter">
                          <i style={{ width: c.progress_percent + '%' }} />
                        </div>
                      </div>
                      <b>{c.progress_percent}%</b>
                    </a>
                  );
                })}
              </section>
              <Achievements data={data} />
            </div>
          </>
        ) : (
          !error && <p role="status">Đang tải hồ sơ…</p>
        )}
        </>}
      </main>
      <Footer student={student} open={open} />
      {panel &&
        (student && user && !Object.hasOwn(policies, panel) ? (
          <StudentDialog
            key={panel}
            name={panel}
            account={user}
            data={data}
            refresh={load}
            elapsed={elapsed}
            open={open}
          />
        ) : (
          <Panel name={panel} open={open} signedIn={!!user} />
        ))}
    </div>
  );
}
