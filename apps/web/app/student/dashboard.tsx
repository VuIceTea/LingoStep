import { enterRoom } from './client';
import { useCallback, useEffect, useState, useRef } from 'react';
import { Header } from '../home/header';
import { Footer } from '../home/footer';
import { Panel } from '../home/panel';
import { policies } from '../home/policies';
import { StudentDialog } from './dialog';
import { Icon, Fire } from './icons';
import { request, type HomeData, type Account, type Course } from './client';
import './student.css';

function Week({ data, edit }: { data: HomeData; edit: () => void }) {
  const today = new Date(data.today),
    offset = (today.getUTCDay() + 6) % 7,
    pct = Math.min(100, Math.floor((data.minutes * 100) / data.goal));
  return (
    <section className="streak box">
      <div className="fire">
        <Fire />
        <div>
          <h2>{data.streak} ngày liên tiếp</h2>
          <p>
            {data.days.includes(data.today)
              ? 'Bạn đang giữ nhịp rất tốt!'
              : data.streak
                ? 'Học hôm nay để giữ chuỗi nhé!'
                : 'Bắt đầu chuỗi học hôm nay!'}
          </p>
        </div>
      </div>
      <div className="week">
        {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((t, i) => {
          const date = new Date(today.getTime() + (i - offset) * 86400000),
            active = data.days.includes(date.toISOString().slice(0, 10));
          return (
            <div
              key={t}
              className={(active ? 'past ' : '') + (i === offset ? 'now' : '')}
            >
              {t}
              <span>
                {active ? <Icon name="check" size={18} /> : date.getUTCDate()}
              </span>
            </div>
          );
        })}
      </div>
      <div className="goal">
        <strong>Mục tiêu hôm nay</strong>
        <button onClick={edit} aria-label="Đổi mục tiêu">
          <Icon name="edit" size={16} />
        </button>
      </div>
      <div className="meter">
        <i style={{ width: pct + '%' }} />
      </div>
      <div className="goaltext">
        <span>
          {data.minutes} / {data.goal} phút
        </span>
        <b>{pct === 100 ? 'Đã đạt mục tiêu' : pct + '%'}</b>
      </div>
    </section>
  );
}
function cover(c: Course) {
  return /writing|viết/i.test(c.title)
    ? 'essay'
    : /toeic|listening/i.test(c.exam + ' ' + c.title)
      ? 'listening'
      : 'foundation';
}
export function Dashboard({ account }: { account: Account }) {
  const elapsed = useRef(0);
  const [data, set] = useState<HomeData>(),
    [panel, setPanel] = useState(''),
    [error, warn] = useState(false);
  function open(n: string) {
    if (!enterRoom(n)) setPanel(n);
  }
  const load = useCallback(async () => {
    try {
      set(await request<HomeData>('me/dashboard/home'));
      warn(false);
    } catch {
      warn(true);
    }
  }, []);
  useEffect(() => {
    void load();
    const refresh = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [load]);
  const course =
      data?.recent_courses.find((c) => c.last_viewed && c.resume_lesson) ??
      data?.recent_courses.find((c) => c.resume_lesson),
    lesson = course?.resume_lesson;
  const title =
      course?.title ||
      (data?.recent_courses.length ? 'Ôn lại kiến thức' : 'Bắt đầu học'),
    split = title.indexOf(' ');
  const date = new Date(data?.today || Date.now()),
    hour = (new Date().getUTCHours() + 7) % 24;
  const greeting =
    hour < 5
      ? 'Xin chào'
      : hour < 12
        ? 'Chào buổi sáng'
        : hour < 14
          ? 'Chào buổi trưa'
          : hour < 18
            ? 'Chào buổi chiều'
            : 'Chào buổi tối';
  return (
    <div id="student">
      <Header user={account} open={open} />
      <main className="wrap">
        {error && (
          <button className="empty" onClick={load}>
            Chưa tải được dữ liệu. Thử lại →
          </button>
        )}
        {!data && !error && (
          <p className="empty" role="status">
            Đang tải tiến độ học tập…
          </p>
        )}
        {data && (
          <>
            <div className="welcome">
              <h1>
                {greeting},{' '}
                <span>
                  {account.displayName.split(' ').slice(-2).join(' ')}!
                </span>{' '}
                <span className="wave">👋</span>
              </h1>
              <span>
                <Icon name="date" />
                {date.toLocaleDateString('vi-VN', {
                  timeZone: 'UTC',
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
              </span>
            </div>
            <div className="duo">
              <section className="continue">
                <img className="student" alt="" src="/home/login.webp" />
                <div className="study">
                  <h2>
                    {title.slice(0, split + 1)}
                    <em>
                      {title.slice(split + 1)}
                      <svg viewBox="0 0 240 12" preserveAspectRatio="none">
                        <path
                          d="M0 8Q105 -6 240 7L224 10Q107 4 0 12"
                          fill="#ffbe32"
                        />
                      </svg>
                    </em>
                  </h2>
                  {course && lesson ? (
                    <>
                      <p>
                        Bài {lesson.position} · {lesson.title}
                      </p>
                      <div className="meta">
                        <Icon name={course.duration ? 'head' : 'book'} />
                        {course.exam}
                        <i />
                        {course.duration ? (
                          <>
                            <Icon name="clock" />
                            {Math.ceil(course.duration / 60000)} phút
                          </>
                        ) : (
                          course.progress_percent + '% hoàn thành'
                        )}
                      </div>
                    </>
                  ) : (
                    <p>
                      {data.total_courses
                        ? 'Bạn đã học hết các bài gần đây.'
                        : 'Chọn khóa học đầu tiên của bạn.'}
                    </p>
                  )}
                  <button
                    className="cta"
                    onClick={() =>
                      open(
                        course && lesson
                          ? 'lesson:' + course.course_id + ':' + lesson.id
                          : 'explore',
                      )
                    }
                  >
                    <svg width="18" height="18" viewBox="0 0 20 20">
                      <path
                        fill="currentColor"
                        d="M4 3Q4 1 6 2L18 9Q20 10 18 11L6 18Q4 19 4 17Z"
                      />
                    </svg>
                    {course
                      ? course.last_viewed
                        ? 'Học tiếp'
                        : 'Bắt đầu'
                      : 'Khám phá'}
                  </button>
                </div>
              </section>
              <Week data={data} edit={() => open('goal')} />
            </div>
            <section id="courses">
              <div className="headline">
                <h2>Khóa học của tôi</h2>
                <button onClick={() => location.assign('/courses')}>
                  Khám phá thêm <Icon name="arrow" />
                </button>
              </div>
              {data.total_courses > data.recent_courses.length && (
                <button className="empty" onClick={() => open('mine:1')}>
                  Xem tất cả {data.total_courses} khóa học →
                </button>
              )}
              <div id="list">
                {!data.recent_courses.length && (
                  <p className="empty">Bạn chưa ghi danh khóa học nào.</p>
                )}
                {data.recent_courses.map((c) => (
                  <button
                    className="course"
                    key={c.course_id}
                    onClick={() => open('course:' + c.course_id)}
                  >
                    <span className="photo">
                      <img src={'/home/' + cover(c) + '.webp'} alt="" />
                      <span className="chip">{c.exam}</span>
                    </span>
                    <span className="caption">
                      <strong>{c.title}</strong>
                      <small>
                        {c.resume_lesson?.title ||
                          (c.total ? 'Đã học hết bài' : 'Chưa có bài học')}
                      </small>
                      <span className="stat">
                        <span>
                          {c.completed}/{c.total} bài học
                        </span>
                        <b>{c.progress_percent}%</b>
                      </span>
                      <span
                        className="meter"
                        title="Ưu tiên tính theo bài bắt buộc"
                      >
                        <i style={{ width: c.progress_percent + '%' }} />
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
            <div className="duo bottom">
              <section className="box" id="history">
                <div className="headline">
                  <h2>Lịch sử luyện thi</h2>
                  <button onClick={() => location.assign('/attempts/history')}>
                    Tiến bộ <Icon name="arrow" />
                  </button>
                </div>
                {!data.history.length && (
                  <p className="empty">Chưa có bài thi đã nộp.</p>
                )}
                {data.history.map((h) => (
                  <button
                    className="result"
                    key={h.id}
                    onClick={() => open('result:' + h.id)}
                  >
                    <i>
                      <Icon
                        name={
                          /listening|toeic/i.test(h.title) ? 'head' : 'book'
                        }
                        size={23}
                      />
                    </i>
                    <span>
                      {h.title}
                      <small>
                        {new Date(h.date).toLocaleDateString('vi-VN', {
                          timeZone: 'Asia/Ho_Chi_Minh',
                        })}{' '}
                        · {Math.ceil(h.seconds / 60)} phút
                      </small>
                    </span>
                    <b>{h.score ?? 'Chờ chấm'}</b>
                    <Icon name="next" size={17} />
                  </button>
                ))}
              </section>
              <section className="revise">
                <img alt="" src="/home/flashcard.webp" />
                <h2>Ôn từ vựng</h2>
                <p>{data.due} thẻ đến hạn ôn</p>
                <button
                  className="cta"
                  onClick={() => location.assign('/flashcards')}
                >
                  {data.due ? 'Ôn ngay' : 'Thêm thẻ'} <Icon name="arrow" />
                </button>
              </section>
            </div>
            {!account.emailVerified && (
              <div className="notice">
                <Icon name="mail" size={23} />
                <span>Xác minh email để bảo vệ tài khoản của bạn.</span>
                <button onClick={() => location.assign('/settings')}>
                  Xác minh ngay <Icon name="arrow" />
                </button>
              </div>
            )}
          </>
        )}
      </main>
      <Footer open={open} student />
      {panel &&
        (Object.hasOwn(policies, panel) ? (
          <Panel name={panel} open={open} signedIn />
        ) : (
          <StudentDialog
            elapsed={elapsed}
            key={panel}
            name={panel}
            account={account}
            data={data}
            open={open}
            refresh={load}
          />
        ))}
    </div>
  );
}
