'use client';
import {downloadDoc,type Doc} from '../../admin/courses/[id]/lessons/client';
import { useParams } from 'next/navigation';
import { useState, useEffect, useRef, useCallback } from 'react';
import { Header } from '../../home/header';
import { Footer } from '../../home/footer';
import { Panel } from '../../home/panel';
import { policies } from '../../home/policies';
import { StudentDialog } from '../../student/dialog';
import { request, type Account, enterRoom } from '../../student/client';
import { icon as i } from '../../courses/[slug]/detail-icons';
import { Practice, type PracticeTest } from './practice';
import { Player, clock } from './player';
import '../../student/student.css';
import './room.css';
type Unit = {
  id: string;
  title: string;
  media: { kind: string; duration_ms: number | null } | null;
  practice_test: PracticeTest | null;
  is_required: boolean;
};
type Room = {
  title: string;
  slug: string;
  exam_type: { code: string };
  overview: { chapters?: { title: string; lessonCount: number }[] };
  cover: string | null;
  notes: Record<string, string>;
  lessons: Unit[];
};
type Progress = {
  progress_percent: number;
  completed_lessons: number;
  lessons: { lesson_id: string; completed: boolean }[];
};
const fmt = (v: number) => String(v).padStart(2, '0');
function chapters(room: Room) {
  let start = 0;
  const items = (room.overview.chapters || [])
    .map((ch) => {
      const offset = start;
      start += ch.lessonCount;
      return {
        title: ch.title,
        offset,
        units: room.lessons.slice(offset, start),
      };
    })
    .filter((c) => c.units.length);
  if (start < room.lessons.length)
    items.push({
      title: start ? 'Bài học bổ sung' : 'Danh sách bài học',
      offset: start,
      units: room.lessons.slice(start),
    });
  return items;
}
export default function Classroom() {
  const { courseId } = useParams<{ courseId: string }>(),
    base = 'courses/' + courseId;
  const [room, setRoom] = useState<Room>(),
    [account, user] = useState<Account>(),
    [progress, update] = useState<Progress>(),
    [index, jump] = useState(0),
    [panel, setPanel] = useState(''),
    [failure, fail] = useState(''),
    [message, say] = useState(''),
    [tab, show] = useState(0),
    [docs,setDocs]=useState<Doc[]>([]),[content, read] = useState<string>(),
    [note, write] = useState(''),
    [busy, wait] = useState(false),
    [practice, active] = useState(false),
    [retry, reload] = useState(0);
  const unit = room?.lessons[index],
    path = base + '/lessons/' + unit?.id,
    elapsed = useRef(0),
    seconds = useRef(0);
  const dirty = !!unit && note !== (room?.notes[unit.id] || '');
  useEffect(() => {
    let live = true;
    async function init() {
      const r = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!r.ok) throw Error('Không kiểm tra được phiên đăng nhập.');
      const u: Account | null = await r.json();
      if (!u) {
        location.replace('/login');
        return;
      }
      if (!live) return;
      user(u);
      const [data, prog, resume] = await Promise.all([
        request<Room>(base + '/room'),
        request<Progress>(base + '/progress'),
        request<{ resume_lesson: { id: string } | null }>(base + '/resume'),
      ]);
      if (!live) return;
      if (!data.lessons.length) throw Error('Khóa học chưa có bài học.');
      const id =
        new URLSearchParams(location.search).get('lesson') ||
        resume.resume_lesson?.id;
      const pos = Math.max(
        0,
        data.lessons.findIndex((l) => l.id === id),
      );
      jump(pos);
      update(prog);
      setRoom(data);
      write(data.notes[data.lessons[pos].id] || '');
    }
    init().catch((e) => {
      if (live) fail(e.message);
    });
    return () => {
      live = false;
    };
  }, [base]);
  useEffect(() => {
    if (!unit) return;
    let live = true;
    async function load() {
      const data = await request<{ content_md: string; documents:Doc[] }>(path);
      if (!live) return;
      await request(path + '/view', 'PUT');
      if (live){read(data.content_md);setDocs(data.documents||[])}
    }
    load().catch((e) => {
      if (live) say(e.message);
    });
    return () => {
      live = false;
    };
  }, [path, retry, unit]);
  useEffect(() => {
    if (!unit || content === undefined || panel) return;
    const timer = setInterval(() => {
      if (!document.hidden && document.hasFocus() && ++seconds.current >= 60) {
        seconds.current = 0;
        request('me/dashboard/minute', 'POST', { lessonId: unit.id }).catch(
          () => say('Chưa ghi nhận được phút học này.'),
        );
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [unit, content, panel]);
  useEffect(() => {
    if (!dirty && !practice) return;
    function leave(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener('beforeunload', leave);
    return () => window.removeEventListener('beforeunload', leave);
  }, [dirty, practice]);
  const refresh = useCallback(
    async () => update(await request<Progress>(base + '/progress')),
    [base],
  );
  function open(n: string) {
    if (!enterRoom(n)) setPanel(n);
  }
  if (!room || !account || !unit || !progress)
    return (
      <main className="wrap section">
        <h2>{failure || 'Đang mở phòng học…'}</h2>
        {failure && <a href="/courses">Quay lại danh sách khóa học</a>}
      </main>
    );
  const groups = chapters(room),
    group = groups.findIndex((c) => c.units.includes(unit)),
    chapter = groups[group],
    done = new Set(
      progress.lessons.filter((l) => l.completed).map((l) => l.lesson_id),
    ),
    complete = done.has(unit.id);
  const code = room.exam_type.code,
    poster =
      room.cover ||
      (code === 'TOEIC'
        ? 'office'
        : code === 'IELTS'
          ? 'listening'
          : 'foundation');
  function go(n: number) {
    if (!room || n === index || busy) return;
    if (
      (dirty || practice) &&
      !confirm(
        'Bạn còn ghi chú chưa lưu hoặc bài luyện tập chưa nộp. Vẫn chuyển bài?',
      )
    )
      return;
    const id = room.lessons[n].id;
    history.replaceState(null, '', '?lesson=' + id);
    active(false);
    jump(n);
    show(0);
    say('');
    read(undefined);
    write(room.notes[id] || '');
    window.scrollTo(0, 0);
  }
  async function save(isNote: boolean) {
    if (!unit || busy || !room) return;
    wait(true);
    say('');
    try {
      if (isNote) {
        await request(path + '/note', 'PUT', { note });
        setRoom({ ...room, notes: { ...room.notes, [unit.id]: note } });
        say('Đã lưu ghi chú.');
      } else {
        const result = await request<Progress>(path + '/complete', 'PUT');
        update(result);
        say('Đã ghi nhận hoàn thành bài học.');
      }
    } catch (e) {
      say(e instanceof Error ? e.message : 'Chưa lưu được.');
    } finally {
      wait(false);
    }
  }
  return (
    <div id="student">
      <Header user={account} catalog open={open} />
      <main id="room" className="wrap">
        <div className="r8 bc8">
          <a href="/courses">Khóa học</a> ›{' '}
          <a href={'/courses/' + room.slug}>{room.title}</a> ›{' '}
          <span>Chương {fmt(group + 1)}</span>
        </div>
        <div className="grid8">
          <div>
            <Player
              key={path}
              path={path}
              kind={unit.media?.kind}
              poster={poster}
              title={unit.title}
              badge={
                room.title.match(/^(TOEIC|IELTS)\s+[\d.]+\+?/i)?.[0] || code
              }
              chapter={group + 1}
            />
            <button
              className="pill8"
              id="mobile8"
              onClick={() =>
                document
                  .getElementById('side8')
                  ?.scrollIntoView({ behavior: 'smooth' })
              }
            >
              {i('list')} Nội dung khóa học{' '}
              <span>{progress.progress_percent}% ⌄</span>
            </button>
            <div className="r8 spread8 lesson8">
              <div>
                <h1>
                  Bài {fmt(index + 1)}. {unit.title}
                </h1>
                <div className="muted8">
                  {chapter.title} · Bài {index - chapter.offset + 1}/
                  {chapter.units.length}
                </div>
              </div>
              <button
                className={complete ? 'pill8' : 'green8'}
                id="finish8"
                disabled={busy || complete || content === undefined}
                onClick={() => save(false)}
              >
                {i('check')}
                {complete ? 'Đã hoàn thành' : 'Đánh dấu hoàn thành'}
              </button>
            </div>
            {message && (
              <p role="status">
                {message}{' '}
                {content === undefined && (
                  <button
                    onClick={() => {
                      say('');
                      reload(retry + 1);
                    }}
                  >
                    Thử lại
                  </button>
                )}
              </p>
            )}
            <div className="box8 info8">
              <div className="tabs8 r8">
                {['Nội dung', 'Ghi chú', 'Luyện tập'].map((name, k) => (
                  <button
                    key={name}
                    className={tab === k ? 'on8' : ''}
                    onClick={() => show(k)}
                  >
                    {i((['book', 'note', 'quiz'] as const)[k])}
                    {name}
                    {k === 1 && dirty ? ' *' : ''}
                  </button>
                ))}
              </div>
              <div id="body8">
                {tab === 0 && (
                  <div className="rich8">
                    {content!==undefined&&docs.length>0&&<section><h3>Tài liệu đính kèm</h3>{docs.map(d=><button key={d.id} style={{display:'block',padding:10,borderRadius:14,marginBottom:6,background:'#e1f8ef',color:'#00634c',overflowWrap:'anywhere'}} onClick={()=>downloadDoc(courseId,unit.id,d).catch(e=>say(e.message))}>↓ {d.name}</button>)}</section>}
                    {content === undefined
                      ? message
                        ? ''
                        : 'Đang tải bài học…'
                      : content.split(/\r?\n/).map((line, j) =>
                          /^#{1,6} /.test(line) ? (
                            <h3 key={j}>{line.replace(/^#+ /, '')}</h3>
                          ) : (
                            <div key={j}>
                              {line
                                .split('**')
                                .map((v, k) =>
                                  k % 2 ? <strong key={k}>{v}</strong> : v,
                                )}
                              {!line && <br />}
                            </div>
                          ),
                        )}
                  </div>
                )}
                {tab === 1 && (
                  <>
                    <h3>Ghi chú của tôi</h3>
                    <textarea
                      rows={5}
                      maxLength={10000}
                      placeholder="Ghi lại điều bạn muốn nhớ…"
                      aria-label="Ghi chú của tôi"
                      disabled={busy || content === undefined}
                      value={note}
                      onChange={(e) => {
                        write(e.target.value);
                        say('');
                      }}
                    />
                    <button
                      className="green8"
                      disabled={busy || !dirty || content === undefined}
                      onClick={() => save(true)}
                    >
                      Lưu ghi chú
                    </button>
                  </>
                )}
                <div hidden={tab !== 2}>
                  <Practice
                    key={path}
                    test={unit.practice_test}
                    active={active}
                  />
                </div>
              </div>
            </div>
            <div className="r8 spread8 bottom8">
              <button disabled={!index || busy} onClick={() => go(index - 1)}>
                {i('back')} Bài trước
              </button>
              <button
                className="pill8"
                disabled={busy || index === room.lessons.length - 1}
                onClick={() => go(index + 1)}
              >
                Bài tiếp theo {i('arrow')}
              </button>
            </div>
          </div>
          <aside className="box8 side8" id="side8">
            <div className="progress8">
              <div className="r8 spread8">
                <h2>Nội dung khóa học</h2>
                <strong id="percent8">{progress.progress_percent}%</strong>
              </div>
              <div id="bar8">
                <div style={{ width: progress.progress_percent + '%' }} />
              </div>
              <div className="muted8">
                Đã hoàn thành {progress.completed_lessons} /{' '}
                {room.lessons.length} bài học
              </div>
            </div>
            {groups.map((g, j) => (
              <details key={j} open={j === group}>
                <summary>
                  <b>{fmt(j + 1)}</b>
                  <span>{g.title}</span>
                  <small>
                    {g.units.filter((l) => done.has(l.id)).length}/
                    {g.units.length}
                  </small>
                  {i('down')}
                </summary>
                {g.units.map((l, k) => (
                  <button
                    key={l.id}
                    className={'unit8 ' + (l === unit ? 'current8' : '')}
                    onClick={() => go(g.offset + k)}
                  >
                    {i(l.media ? 'play' : 'book')}
                    <span>
                      {l.title}
                      <small>
                        {l.media?.duration_ms
                          ? clock(l.media.duration_ms / 1000) + ' · '
                          : ''}
                        {l.is_required ? 'Bắt buộc' : 'Tự chọn'}
                      </small>
                    </span>
                    {done.has(l.id) ? (
                      <b className="done8" aria-label="Đã hoàn thành">
                        {i('check', 13)}
                      </b>
                    ) : (
                      <b className="circle8" />
                    )}
                  </button>
                ))}
              </details>
            ))}
          </aside>
        </div>
      </main>
      <Footer student open={open} />
      {panel &&
        (Object.hasOwn(policies, panel) ? (
          <Panel name={panel} open={open} signedIn />
        ) : (
          <StudentDialog
            key={panel}
            name={panel}
            account={account}
            elapsed={elapsed}
            open={open}
            refresh={refresh}
          />
        ))}
    </div>
  );
}
