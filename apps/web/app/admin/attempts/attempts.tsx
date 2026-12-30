'use client';
import { useState, useEffect, useRef, type CSSProperties } from 'react';
import { Icon } from '../icons';
import { Dropdown } from '../question-bank/dropdown';
import '../users/accounts.css';
import '../question-bank/bank.css';
import './attempts.css';
const states: Record<string, string> = {
  pending_review: 'Chờ chấm',
  graded: 'Đã chấm',
  in_progress: 'Đang thi',
  submitted: 'Đang xử lý',
};
type Row = {
  id: string;
  status: string;
  started_at: string;
  submitted_at: string | null;
  overall_score: string | null;
  user: { display_name: string; email: string };
  testVersion: { title_snapshot: string; version_no: number };
};
type Summary = {
  id: string;
  title: string;
  total: number;
  pending: number;
  graded: number;
  average: number | null;
  passed: number;
  minutes: number | null;
  bins: number[];
};
type Data = {
  stats: Summary[];
  rows: Row[];
  total: number;
  hard: {
    version: string;
    part: string;
    number: number;
    prompt: string;
    wrong: number;
    total: number;
  }[];
};
type Question = {
  id: string;
  prompt: string;
  context: string | null;
  points: number;
  choices?: { choices?: string[] };
  key?: { correctIndexes?: number[]; acceptedAnswers?: string[] };
  answer?: {
    answer_date?: { text?: string; indexes?: number[] };
    media_id?: string;
    is_correct: boolean | null;
    awarded_points: string;
  };
};
type Detail = Row & {
  sections: {
    id: string;
    title: string;
    manual: boolean;
    status: string;
    max: number;
    score: string | null;
    feedback?: string;
    questions: Question[];
  }[];
};
const url = '/api/auth/admin-attempts';
async function get<T>(query: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url + '?' + query, {
    signal,
    cache: 'no-store',
  });
  if (!response.ok)
    throw Error(
      'Không tải được dữ liệu lượt thi. Kiểm tra kết nối và quyền quản trị.',
    );
  return response.json();
}
function Person({ r }: { r: Row }) {
  return (
    <div className="person">
      <span className={'face t' + (parseInt(r.id[0], 16) % 6)}>
        {r.user.display_name
          .split(' ')
          .slice(-2)
          .map((w) => w[0])
          .join('')}
      </span>
      <div>
        {r.user.display_name}
        <small title={r.id}>LT-{r.id.slice(0, 8).toUpperCase()}</small>
      </div>
    </div>
  );
}
const title = (r: Row) =>
  r.testVersion.title_snapshot + ' · V' + r.testVersion.version_no;
function duration(r: Row) {
  const minutes = Math.max(
    0,
    Math.round(
      ((r.submitted_at ? Date.parse(r.submitted_at) : Date.now()) -
        Date.parse(r.started_at)) /
        60000,
    ),
  );
  return minutes ? minutes + ' phút' : '<1 phút';
}
export default function Attempts() {
  const [data, set] = useState<Data>(),
    [version, pick] = useState(''),
    [status, filter] = useState(''),
    [search, type] = useState(''),
    [page, go] = useState(1),
    [quality, chart] = useState(false),
    [id, open] = useState(''),
    [revision, refresh] = useState(0),
    [error, fail] = useState(''),
    [busy, wait] = useState(true);
  useEffect(() => {
    const ac = new AbortController();
    const query = new URLSearchParams(
      quality ? { quality: '1' } : { page: String(page) },
    );
    if (version) query.set('version', version);
    if (!quality && search.trim()) query.set('search', search.trim());
    if (!quality && status) query.set('status', status);
    wait(true);
    fail('');
    const timer = setTimeout(
      () =>
        get<Data>(query.toString(), ac.signal)
          .then((d) => {
            if (ac.signal.aborted) return;
            if (!quality && page > 1 && d.total <= (page - 1) * 8) {
              go(page - 1);
              return;
            }
            set(d);
          })
          .catch((e) => {
            if (!ac.signal.aborted) fail(e.message);
          })
          .finally(() => {
            if (!ac.signal.aborted) wait(false);
          }),
      search && !quality ? 250 : 0,
    );
    return () => {
      clearTimeout(timer);
      ac.abort();
    };
  }, [version, status, page, quality, search, revision]);
  const stats = data?.stats.filter((s) => !version || s.id === version) ?? [];
  const sum = (key: 'total' | 'pending' | 'graded') =>
    stats.reduce((n, s) => n + s[key], 0);
  const average = sum('graded')
    ? (
        stats.reduce((n, s) => n + (s.average ?? 0) * s.graded, 0) /
        sum('graded')
      ).toFixed(1) + '/10'
    : '—';
  function select(s: string) {
    type('');
    filter(s);
    go(1);
    chart(false);
  }
  return (
    <main id="directory14" className="bank51 attempts54">
      <div className="title">
        <div>
          <h1>Quản lý lượt thi</h1>
          <p>
            Theo dõi kết quả, chấm bài tự luận và đánh giá chất lượng đề thi.
          </p>
        </div>
        <button className="btn solid" onClick={() => select('pending_review')}>
          <Icon n="edit" /> Chấm tự luận ({sum('pending')})
        </button>
      </div>
      <section className="stats">
        {['Tổng lượt thi', 'Chờ chấm', 'Đã chấm', 'Điểm trung bình'].map(
          (label, i) => (
            <button
              key={label}
              className="box"
              style={
                {
                  '--c': ['#008269', '#c57204', '#3168cd', '#7849d6'][i],
                  '--bg': ['#dcf8ef', '#fff0d9', '#e6f1ff', '#f0eaff'][i],
                } as CSSProperties
              }
              onClick={() =>
                i === 3
                  ? chart(true)
                  : select(['', 'pending_review', 'graded'][i])
              }
            >
              <div className="ico">
                <Icon n={(['test', 'time', 'check', 'chart'] as const)[i]} />
              </div>
              <div>
                <small>{label}</small>
                <b>
                  {data && !error
                    ? [sum('total'), sum('pending'), sum('graded'), average][i]
                    : '—'}
                </b>
              </div>
            </button>
          ),
        )}
      </section>
      <div className="line54 apart54 switch54">
        <div className="line54">
          {['Danh sách lượt thi', 'Chất lượng đề thi'].map((t, i) => (
            <button
              className={'btn ' + (Boolean(i) === quality ? 'solid' : 'white')}
              key={t}
              onClick={() => chart(!!i)}
            >
              <Icon n={i ? 'chart' : 'list'} />
              {t}
            </button>
          ))}
        </div>
        <Dropdown
          label="Đề thi"
          icon="book"
          placeholder="Tất cả đề thi"
          options={Object.fromEntries(
            (data?.stats ?? []).map((s) => [s.id, s.title]),
          )}
          value={version}
          change={(x) => {
            pick(x);
            go(1);
          }}
        />
      </div>
      {error && (
        <p role="alert">
          {error}{' '}
          <button className="btn white" onClick={() => refresh((v) => v + 1)}>
            Thử lại
          </button>
        </p>
      )}
      {quality ? (
        busy ? (
          <p>Đang tổng hợp…</p>
        ) : (
          data && !error && <Quality stats={stats} hard={data.hard} />
        )
      ) : (
        <section className="box directory">
          <div className="filters142">
            <label className="search">
              <Icon n="search" />
              <input
                value={search}
                onChange={(e) => {
                  type(e.target.value);
                  go(1);
                }}
                maxLength={150}
                placeholder="Tìm học viên, email, mã lượt thi…"
              />
            </label>
            <Dropdown
              label="Trạng thái"
              icon="filter"
              value={status}
              options={states}
              placeholder="Tất cả trạng thái"
              change={(x) => {
                filter(x);
                go(1);
              }}
            />
          </div>
          <div className="scroll54">
            <table>
              <thead>
                <tr>
                  {[
                    'Học viên',
                    'Đề thi',
                    'Bắt đầu',
                    'Thời lượng',
                    'Điểm gốc',
                    'Trạng thái',
                    'Thao tác',
                  ].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {!busy &&
                  !error &&
                  data?.rows.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <Person r={r} />
                      </td>
                      <td>{title(r)}</td>
                      <td>
                        {new Date(r.started_at).toLocaleString('vi-VN', {
                          hour: '2-digit',
                          minute: '2-digit',
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                        })}
                      </td>
                      <td>{duration(r)}</td>
                      <td>
                        <b>{r.overall_score ?? '—'}</b>
                      </td>
                      <td>
                        <span className={'chip54 ' + r.status}>
                          {states[r.status] ?? r.status}
                        </span>
                      </td>
                      <td>
                        <button
                          className={
                            'btn ' +
                            (r.status === 'pending_review' ? 'solid' : 'white')
                          }
                          onClick={() => open(r.id)}
                        >
                          <Icon
                            n={r.status === 'pending_review' ? 'edit' : 'eye'}
                          />
                          {r.status === 'pending_review'
                            ? 'Chấm bài'
                            : 'Chi tiết'}
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <div className="pager">
            {busy ? (
              'Đang tải…'
            ) : error ? (
              ''
            ) : data?.total ? (
              <>
                {(page - 1) * 8 + 1}–{Math.min(page * 8, data.total)} /{' '}
                {data.total} lượt thi
                <div className="line54">
                  <button
                    aria-label="Trang trước"
                    className="round"
                    disabled={page === 1}
                    onClick={() => go(page - 1)}
                  >
                    <Icon n="prev" />
                  </button>
                  {page} / {Math.ceil(data.total / 8)}
                  <button
                    aria-label="Trang sau"
                    className="round"
                    disabled={page * 8 >= data.total}
                    onClick={() => go(page + 1)}
                  >
                    <Icon n="next" />
                  </button>
                </div>
              </>
            ) : (
              'Chưa có lượt thi phù hợp.'
            )}
          </div>
        </section>
      )}
      {id && (
        <Review
          id={id}
          close={() => open('')}
          saved={() => refresh((v) => v + 1)}
        />
      )}
    </main>
  );
}
function Quality({ stats, hard }: { stats: Summary[]; hard: Data['hard'] }) {
  const labels = ['<4', '4–<6', '6–<8', '8–<9', '9–10'];
  const bins = labels.map((_, i) => stats.reduce((n, s) => n + s.bins[i], 0));
  const graded = stats.filter((s) => s.graded);
  if (!graded.length)
    return <p className="box pad54">Chưa có bài đã chấm để thống kê.</p>;
  return (
    <>
      <div className="grid54">
        <div className="box pad54">
          <h2>Phân bố điểm</h2>
          <p>
            {bins.reduce((a, b) => a + b, 0)} bài đã chấm · Quy đổi theo điểm
            tối đa các phần đã thi.
          </p>
          <div className="plot54">
            {bins.map((n, i) => (
              <div
                key={i}
                style={{ height: (n * 85) / Math.max(...bins) + '%' }}
              >
                <b>{n}</b>
                <small>{labels[i]}</small>
              </div>
            ))}
          </div>
        </div>
        <div className="box pad54 rates54">
          <h2>Tỷ lệ đạt từ 5/10</h2>
          {graded.map((s) => (
            <div key={s.id}>
              <div className="line54 apart54">
                <b>{s.title}</b>
                {Math.round((s.passed * 100) / s.graded)}%
              </div>
              <div className="bar54">
                <i style={{ width: (s.passed * 100) / s.graded + '%' }} />
              </div>
              <p>
                {s.graded} bài · Trung bình {s.average?.toFixed(1)}/10 ·{' '}
                {s.minutes === null ? '—' : Math.round(s.minutes)} phút/bài
              </p>
            </div>
          ))}
        </div>
      </div>
      <section className="box pad54">
        <h2>Câu hỏi có tỷ lệ sai cao nhất</h2>
        <p>Tính cả câu bỏ trống trong phần chấm tự động.</p>
        {!hard.length && <p>Chưa có dữ liệu câu hỏi.</p>}
        {hard.map((h, i) => (
          <div className="line54 apart54 soft54" key={i}>
            <div>
              <b>
                {stats.find((s) => s.id === h.version)?.title} · {h.part} · Câu{' '}
                {h.number}
              </b>
              <p>{h.prompt}</p>
            </div>
            <span className="chip54 pending_review">
              {h.wrong}/{h.total} bài sai ·{' '}
              {Math.round((h.wrong * 100) / h.total)}%
            </span>
          </div>
        ))}
      </section>
    </>
  );
}

function Review({
  id,
  close,
  saved,
}: {
  id: string;
  close: () => void;
  saved: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    [row, set] = useState<Detail>(),
    [error, fail] = useState(''),
    [busy, wait] = useState(false),
    [revision, reload] = useState(0),
    [note, notice] = useState('');
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  useEffect(() => {
    const ac = new AbortController();
    get<Detail>('id=' + id, ac.signal)
      .then(set)
      .catch((e) => {
        if (!ac.signal.aborted) fail(e.message);
      });
    return () => ac.abort();
  }, [id, revision]);
  async function grade(section: string, form: FormData) {
    wait(true);
    fail('');
    notice('');
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          section,
          sectionScore: Number(form.get('score')),
          feedback: form.get('feedback'),
        }),
      });
      if (res.status === 409) {
        set(undefined);
        reload((n) => n + 1);
        throw Error('Phần thi đã thay đổi. Vui lòng kiểm tra kết quả mới.');
      }
      if (!res.ok)
        throw Error(
          res.status === 400
            ? 'Kiểm tra điểm và nội dung nhận xét.'
            : 'Không lưu được điểm. Vui lòng thử lại.',
        );
      set(undefined);
      saved();
      notice('Đã lưu điểm và nhận xét.');
      reload((n) => n + 1);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <dialog
      id="review54"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="line54 apart54">
        <h2>
          {row?.status === 'pending_review'
            ? 'Chấm bài tự luận'
            : 'Chi tiết lượt thi'}
        </h2>
        <button
          className="round"
          disabled={busy}
          aria-label="Đóng"
          onClick={close}
        >
          <Icon n="close" />
        </button>
      </div>
      {note && <p role="status">{note}</p>}
      {error && <p role="alert">{error}</p>}
      {!row && !error && 'Đang tải…'}
      {row && (
        <>
          <div className="line54 soft54 apart54">
            <div>
              <Person r={row} />
              <small>{row.user.email}</small>
            </div>
            <b>{title(row)}</b>
            <span>
              {duration(row)} · {states[row.status]}
            </span>
          </div>
          {row.overall_score !== null && (
            <h2>
              Tổng điểm gốc {row.overall_score} /{' '}
              {Number(row.sections.reduce((a, b) => a + b.max, 0).toFixed(2))}
            </h2>
          )}
          {row.status === 'in_progress' && <p>Học viên chưa nộp bài.</p>}
          {row.sections.map((s) => {
            const marking =
              row.status === 'pending_review' &&
              s.manual &&
              s.status === 'pending';
            return (
              <section className="pad54" key={s.id}>
                <h3>
                  {s.title} · {s.score ?? '—'} / {s.max} điểm
                </h3>
                <div className={marking ? 'grid54' : ''}>
                  <div>
                    {s.questions.map((q, i) => {
                      const answer = q.answer?.answer_date;
                      const choices = (indexes?: number[]) =>
                        indexes
                          ?.map(
                            (j) =>
                              String.fromCharCode(65 + j) +
                              '. ' +
                              (q.choices?.choices?.[j] ?? ''),
                          )
                          .join(' · ');
                      return (
                        <article key={q.id} className="soft54">
                          {q.context && <p>{q.context}</p>}
                          <b>
                            Câu {i + 1}. {q.prompt}
                          </b>
                          <p>
                            Bài làm ·{' '}
                            {answer?.text ||
                              choices(answer?.indexes) ||
                              (q.answer?.media_id
                                ? 'Có tệp đính kèm'
                                : 'Chưa trả lời')}
                          </p>
                          {!s.manual && (
                            <>
                              <p>
                                Đáp án ·{' '}
                                {choices(q.key?.correctIndexes) ||
                                  q.key?.acceptedAnswers?.join(' / ') ||
                                  '—'}
                              </p>
                              {s.status === 'graded' && (
                                <span
                                  className={
                                    'chip54 ' +
                                    (q.answer?.is_correct
                                      ? 'graded'
                                      : 'pending_review')
                                  }
                                >
                                  {q.answer?.is_correct
                                    ? 'Đúng'
                                    : answer
                                      ? 'Sai'
                                      : 'Bỏ trống'}{' '}
                                  · {q.answer?.awarded_points ?? 0}/{q.points}
                                </span>
                              )}
                            </>
                          )}
                        </article>
                      );
                    })}
                  </div>
                  {marking && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void grade(s.id, new FormData(e.currentTarget));
                      }}
                    >
                      <label>
                        Điểm phần thi · Tối đa {s.max}
                        <input
                          required
                          name="score"
                          type="number"
                          step="0.01"
                          min={0}
                          max={s.max}
                          placeholder="Nhập điểm"
                        />
                      </label>
                      <label>
                        Nhận xét cho học viên
                        <textarea
                          name="feedback"
                          required
                          maxLength={10000}
                          rows={6}
                          placeholder="Điểm mạnh và nội dung cần cải thiện…"
                        />
                      </label>
                      <button className="btn solid" disabled={busy}>
                        <Icon n="check" /> Lưu điểm
                      </button>
                    </form>
                  )}
                </div>
                {s.feedback && <p>Nhận xét · {s.feedback}</p>}
              </section>
            );
          })}
        </>
      )}
    </dialog>
  );
}
