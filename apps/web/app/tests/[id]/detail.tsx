'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Header } from '../../home/header';
import { Footer } from '../../home/footer';
import { Panel } from '../../home/panel';
import { policies } from '../../home/policies';
import { StudentDialog } from '../../student/dialog';
import { request, type Account } from '../../student/client';
import { Practice } from '../../learn/[courseId]/practice';
import { icon, badge } from '../icons';
import '../../student/student.css';
import './detail.css';

type Section = {
  id: string;
  position: number;
  title: string;
  code: string;
  skill: string;
  total_questions: number;
  suggested_seconds: number | null;
};
type Exam = {
  id: string;
  title: string;
  exam_type: { code: string };
  duration_seconds: number;
  total_questions: number;
  attempts: number;
  sections: Section[];
};
type Row = {
  id: string;
  status: string;
  mode: string;
  sectionId: string | null;
  started_at: string;
  deadline_at: string | null;
  score: number | null;
};
type Personal = { attempts: Row[]; saved: boolean; maximum: number | null };
type Result = {
  sections: {
    section_id: string;
    title: string;
    raw_points: number | null;
    scaled_points: number | null;
    max_points: number;
  }[];
};
type Popup =
  | { type: 'history' }
  | { type: 'result'; row: Row }
  | { type: 'start'; row?: Row; part?: Section }
  | { type: 'login' };
const time = (n: number) =>
  n < 60
    ? n + ' giây'
    : Math.floor(n / 60) + ' phút' + (n % 60 ? ' ' + (n % 60) + ' giây' : '');
const date = (s: string) =>
  new Date(s).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
const live = (a: Row) =>
  a.status === 'in_progress' &&
  (!a.deadline_at || Date.parse(a.deadline_at) > Date.now());
const label = (a: Row) =>
  live(a)
    ? 'Tiếp tục'
    : a.score !== null
      ? a.score + ' điểm'
      : a.status === 'in_progress'
        ? 'Hết giờ'
        : 'Đang chấm';
const art: Record<string, Parameters<typeof badge>[0]> = {
  listening: 'listen',
  reading: 'read',
  writing: 'write',
  speaking: 'speak',
};
function Chart({ rows }: { rows: Row[] }) {
  const values = rows.map((r) => r.score ?? 0),
    min = Math.min(...values),
    max = Math.max(...values);
  const points = values.map((v, j) => ({
    x: values.length === 1 ? 160 : 24 + (272 * j) / (values.length - 1),
    y: min === max ? 49 : 76 - (52 * (v - min)) / (max - min),
  }));
  const path = 'M' + points.map((p) => p.x + ' ' + p.y).join('L');
  return (
    <svg
      className="chart10"
      viewBox="0 0 320 118"
      aria-label={'Điểm thi thử: ' + values.join(', ')}
    >
      <defs>
        <linearGradient id="fill10" x2="0" y2="1">
          <stop stopColor="#6adbb0" stopOpacity=".38" />
          <stop offset="1" stopColor="#6adbb0" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={path + 'V96H24Z'} fill="url(#fill10)" />
      <path d={path} stroke="#009a73" strokeWidth="3" fill="none" />
      {points.map(({ x, y }, j) => (
        <g key={rows[j].id}>
          <circle
            cx={x}
            cy={y}
            r="5"
            fill="white"
            stroke="#009a73"
            strokeWidth="3"
          />
          <text
            x={x}
            y={y - 12}
            textAnchor="middle"
            fontSize="12"
            fontWeight="700"
            fill="#00755e"
          >
            {values[j]}
          </text>
          <text x={x} y="111" textAnchor="middle" fontSize="11" fill="#5f7770">
            {date(rows[j].started_at)}
          </text>
        </g>
      ))}
    </svg>
  );
}
export default function Detail({ exam: e }: { exam: Exam }) {
  const [user, setUser] = useState<Account | null>(null),
    [panel, setPanel] = useState(''),
    [personal, setPersonal] = useState<Personal>(),
    [loading, load] = useState(true),
    [busy, wait] = useState(false),
    [error, warn] = useState(''),
    [full, setFull] = useState(!e.sections.length),
    [selected, choose] = useState(e.sections[0]),
    [popup, setPopup] = useState<Popup>(),
    [running, run] = useState(false),
    [result, setResult] = useState<Result | null>(),
    [hits, setHits] = useState(e.attempts);
  const dialog = useRef<HTMLDialogElement>(null),
    elapsed = useRef(0),
    student = !!user?.roles.includes('student');
  const refresh = useCallback(async () => {
    try {
      setPersonal(await request<Personal>('tests/' + e.id + '/personal'));
      warn('');
    } catch {
      warn('Chưa tải được dữ liệu cá nhân. Vui lòng tải lại trang.');
    }
  }, [e.id]);
  useEffect(() => {
    let current = true;
    fetch('/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const u = await r.json();
        if (!current) return;
        setUser(u);
        if (u?.roles.includes('student')) await refresh();
      })
      .catch(() => warn('Không kiểm tra được phiên đăng nhập.'))
      .finally(() => load(false));
    return () => {
      current = false;
    };
  }, [refresh]);
  useEffect(() => {
    if (popup?.type !== 'result') return;
    let current = true;
    const a = popup.row,
      path = 'test-attempts/' + a.id;
    async function read() {
      if (a.status === 'in_progress') {
        await request(path + '/expire', 'POST', {});
        await refresh();
      }
      const data = await request<Result>(path + '/result');
      if (current) setResult(data);
    }
    read().catch(() => {
      if (current) setResult(null);
    });
    return () => {
      current = false;
    };
  }, [popup, refresh]);
  function open(n: string) {
    if (['login', 'register', 'settings'].includes(n)) location.assign('/' + n);
    else setPanel(n);
  }
  function show(p: Popup) {
    setResult(undefined);
    setPopup(student ? p : { type: 'login' });
    if (!dialog.current?.open) dialog.current?.showModal();
  }
  async function save() {
    if (!student) return show({ type: 'login' });
    if (!personal) return;
    wait(true);
    try {
      const saved = !personal.saved;
      await request('tests/' + e.id + '/bookmark', 'PUT', { saved });
      setPersonal({ ...personal, saved });
      warn('');
    } catch {
      warn('Chưa lưu được thay đổi. Vui lòng thử lại.');
    } finally {
      wait(false);
    }
  }
  const groups = new Map<string, Section[]>();
  for (const s of e.sections) {
    const k = s.skill.toLowerCase();
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(s);
  }
  const rows = personal?.attempts || [],
    graded = rows.filter((a) => a.mode === 'full' && a.score !== null),
    recent = graded.slice(0, 3).reverse();
  const code = e.exam_type.code,
    title = e.title.toLowerCase().startsWith(code.toLowerCase() + ' ')
      ? e.title.slice(code.length + 1)
      : e.title;
  const number = title.match(/\s+\d+$/)?.[0] || '';
  const kind = /mini|đề ngắn/i.test(title)
    ? 'Đề ngắn'
    : /full test|đề đầy đủ/i.test(title)
      ? 'Đề đầy đủ'
      : e.duration_seconds < 1800
        ? 'Đề ngắn'
        : groups.size === 1
          ? 'Theo kỹ năng'
          : 'Đề đầy đủ';
  const partName = (s: Section) => 'Part ' + s.position + ' · ' + s.title;
  const part = full ? undefined : selected;
  const pending = rows.find(
    (a) =>
      live(a) &&
      (part
        ? a.mode === 'practice' && a.sectionId === part.id
        : a.mode === 'full'),
  );
  const start = () => show({ type: 'start', part, row: pending });
  const action = pending
    ? 'Tiếp tục làm bài'
    : full
      ? 'Bắt đầu thi thử'
      : 'Bắt đầu luyện tập';
  const locked =
    busy || loading || !e.sections.length || !!(student && !personal);
  function inspect(a: Row) {
    if (live(a))
      show({
        type: 'start',
        row: a,
        part: e.sections.find((s) => s.id === a.sectionId),
      });
    else show({ type: 'result', row: a });
  }
  const selectedRow =
    popup?.type === 'result'
      ? (rows.find((a) => a.id === popup.row.id) ?? popup.row)
      : undefined;
  return (
    <div id={student ? 'student' : undefined}>
      <Header exams user={user} open={open} />
      <main className="wrap" id="exam10">
        <div className="r10 crumb10">
          <a href="/">Trang chủ</a> › <a href="/tests">Thư viện đề thi</a>
          <span>›　{title}</span>
        </div>
        <div className="hero10">
          <div className="r10">
            <span className="badge10 type10">{code}</span>
            <span className="badge10 orange10">
              <b className="bubble10">{badge('full')}</b>
              {kind}
            </span>
          </div>
          <h1>
            {number ? title.slice(0, -number.length) : title}
            <span>{number}</span>
          </h1>
          <div className="r10 metrics10">
            <span className="r10">
              {icon('clock')}
              {time(e.duration_seconds)}
            </span>
            <span className="r10">
              {icon('list')}
              {e.total_questions} câu
            </span>
            <span className="r10">
              {icon('full')}
              {e.sections.length} phần
            </span>
            <span className="r10">
              {icon('users')}
              {hits.toLocaleString('vi-VN')} lượt
            </span>
          </div>
          <button
            id="save10"
            disabled={busy || loading || (student && !personal)}
            aria-label={personal?.saved ? 'Bỏ lưu đề' : 'Lưu đề'}
            aria-pressed={!!personal?.saved}
            onClick={save}
          >
            {icon('mark')}
            <span>{personal?.saved ? 'Đã lưu' : 'Lưu đề'}</span>
          </button>
        </div>
        {error && (
          <p role="alert" className="alert10">
            {error}
          </p>
        )}
        <div className="grid10">
          <div className="sheet10">
            <h2>Chọn hình thức làm bài</h2>
            <div className="switch10">
              <button
                aria-pressed={!full}
                disabled={!e.sections.length}
                onClick={() => setFull(false)}
              >
                {icon('target')}Luyện từng phần
              </button>
              <button aria-pressed={full} onClick={() => setFull(true)}>
                {icon('clock')}Thi thử toàn đề
              </button>
            </div>
            <p className="desc10">
              {full
                ? 'Làm cả ' +
                  e.sections.length +
                  ' phần trong ' +
                  time(e.duration_seconds) +
                  '. Đồng hồ bắt đầu khi bạn vào thi.'
                : 'Chọn một phần để luyện tập theo thời gian gợi ý.'}
            </p>
            {Array.from(groups, ([key, list]) => (
              <details open key={key}>
                <summary>
                  <span
                    className={
                      'bubble10 ' +
                      (key === 'reading' || key === 'writing' ? 'purple10' : '')
                    }
                  >
                    {badge(art[key] || 'full')}
                  </span>
                  <strong>{key.charAt(0).toUpperCase() + key.slice(1)}</strong>
                  <small>
                    {list.reduce((n, s) => n + s.total_questions, 0)} câu
                    {list.every((s) => s.suggested_seconds)
                      ? ' · ' +
                        time(list.reduce((n, s) => n + s.suggested_seconds!, 0))
                      : ''}
                  </small>
                  {icon('down')}
                </summary>
                {list.map((s) => (
                  <label className="part10" key={s.id} aria-disabled={full}>
                    <input
                      type="radio"
                      name="section"
                      value={s.id}
                      hidden={full}
                      disabled={full}
                      checked={part?.id === s.id}
                      onChange={() => choose(s)}
                    />
                    <strong>Part {s.position}</strong>
                    <span>{s.title}</span>
                    <small>{s.total_questions} câu</small>
                  </label>
                ))}
              </details>
            ))}
            <button
              className="start10 mobile10"
              disabled={locked}
              onClick={start}
            >
              {action}
              {icon('arrow')}
            </button>
          </div>
          <aside className="side10">
            <section className="sheet10 ready10">
              <h2>{part ? partName(part) : 'Thi thử toàn đề'}</h2>
              <div className="preview10" aria-live="polite">
                <div>
                  <span className="r10">{icon('list')} Số câu hỏi</span>
                  <b>{part?.total_questions ?? e.total_questions} câu</b>
                </div>
                <div>
                  <span className="r10">{icon('clock')} Thời gian</span>
                  <b>{time(part?.suggested_seconds ?? e.duration_seconds)}</b>
                </div>
              </div>
              <button className="start10" disabled={locked} onClick={start}>
                {action}
                {icon('arrow')}
              </button>
            </section>
            <section className="sheet10 result10">
              <div className="r10 split10">
                <h2>Kết quả của bạn</h2>
                <button
                  disabled={loading}
                  onClick={() => show({ type: 'history' })}
                  className="link10"
                >
                  {icon('history')} Lịch sử
                </button>
              </div>
              {recent.length ? (
                <>
                  <div className="r10 split10 score10">
                    <div>
                      <strong>
                        {Math.max(...graded.map((a) => a.score!))}
                      </strong>
                      {personal?.maximum ? ' / ' + personal.maximum : ' điểm'}
                    </div>
                    <div className="r10 desc10">
                      {icon('cup')} Điểm cao nhất
                    </div>
                  </div>
                  <p className="desc10">
                    {recent.length} lần thi thử gần nhất đã chấm
                  </p>
                  <Chart rows={recent} />
                  <button className="link10" onClick={() => inspect(graded[0])}>
                    Xem kết quả gần nhất {icon('arrow')}
                  </button>
                </>
              ) : (
                <div className="empty10">
                  {loading
                    ? 'Đang tải…'
                    : student
                      ? 'Chưa có điểm thi toàn đề. Kết quả luyện từng phần nằm trong lịch sử.'
                      : 'Đăng nhập bằng tài khoản học viên để xem tiến bộ của bạn.'}
                </div>
              )}
            </section>
          </aside>
        </div>
        <dialog
          ref={dialog}
          className={running ? 'wide10' : ''}
          onClose={() => {
            if (popup?.type === 'start') void refresh();
            setPopup(undefined);
            run(false);
          }}
        >
          <div className="r10 split10">
            <h2>
              {popup?.type === 'login'
                ? 'Tài khoản học viên'
                : popup?.type === 'history'
                  ? 'Lịch sử làm bài'
                  : popup?.type === 'result'
                    ? 'Kết quả làm bài'
                    : running
                      ? 'Đang làm bài'
                      : popup?.row
                        ? 'Tiếp tục làm bài'
                        : 'Xác nhận làm bài'}
            </h2>
            <button aria-label="Đóng" onClick={() => dialog.current?.close()}>
              {icon('close')}
            </button>
          </div>
          {popup?.type === 'login' && (
            <>
              <p>
                Bạn cần đăng nhập bằng tài khoản học viên để sử dụng chức năng
                này.
              </p>
              {!user && <a href="/login">Đăng nhập →</a>}
            </>
          )}
          {popup?.type === 'history' && (
            <>
              {!rows.length && <p>Bạn chưa làm đề này.</p>}
              {rows.map((a) => {
                const section = e.sections.find((s) => s.id === a.sectionId);
                return (
                  <button
                    className="history10"
                    key={a.id}
                    onClick={() => inspect(a)}
                  >
                    <span>
                      {section ? partName(section) : 'Thi thử toàn đề'}
                      <small>
                        {new Date(a.started_at).toLocaleString('vi-VN')}
                      </small>
                    </span>
                    <strong>{label(a)}</strong>
                  </button>
                );
              })}
            </>
          )}
          {selectedRow && (
            <>
              <p>
                <b>{label(selectedRow)}</b> ·{' '}
                {new Date(selectedRow.started_at).toLocaleString('vi-VN')}
              </p>
              <a className="link10" href={`/attempts/${selectedRow.id}/result`}>
                Xem kết quả chi tiết →
              </a>
              {result === null ? (
                <p>Chưa tải được điểm chi tiết.</p>
              ) : (
                result?.sections.map((s) => (
                  <div key={s.section_id} className="r10 split10">
                    <span>{s.title}</span>
                    <strong>
                      {s.scaled_points !== null
                        ? s.scaled_points + ' điểm'
                        : s.raw_points !== null
                          ? s.raw_points + ' / ' + s.max_points
                          : 'Đang chấm'}
                    </strong>
                  </div>
                ))
              )}
              <button
                className="link10"
                onClick={() => show({ type: 'history' })}
              >
                Xem lịch sử
              </button>
            </>
          )}
          {popup?.type === 'start' && (
            <>
              <p>
                <b>{popup.part ? partName(popup.part) : 'Thi thử toàn đề'}</b>
                <br />
                {popup.part?.total_questions ?? e.total_questions} câu ·{' '}
                {time(popup.part?.suggested_seconds ?? e.duration_seconds)}
              </p>
              {!running && popup.row?.deadline_at && (
                <p>
                  Hạn nộp bài lúc{' '}
                  {new Date(popup.row.deadline_at).toLocaleTimeString('vi-VN')}.
                </p>
              )}
              <Practice
                library={{
                  id: e.id,
                  sectionId: popup.part?.id,
                  resume: popup.row?.id,
                  finished: () => {
                    void refresh();
                  },
                }}
                active={(v) => {
                  run(v);
                  if (v && !popup.row) setHits((h) => h + 1);
                }}
              />
              {running && (
                <p className="desc10">
                  Đồng hồ vẫn chạy nếu đóng cửa sổ. Hãy lưu câu trả lời trước
                  khi thoát.
                </p>
              )}
            </>
          )}
        </dialog>
      </main>
      <Footer open={open} student={student} />
      {panel &&
        (student && user && !Object.hasOwn(policies, panel) ? (
          <StudentDialog
            key={panel}
            name={panel}
            open={open}
            refresh={refresh}
            account={user}
            elapsed={elapsed}
          />
        ) : (
          <Panel name={panel} open={open} signedIn={!!user} />
        ))}
    </div>
  );
}
