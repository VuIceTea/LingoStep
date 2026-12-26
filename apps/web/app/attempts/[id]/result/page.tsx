'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { request } from '../../../student/client';
import { Media } from '../../../learn/[courseId]/practice';
import { icon } from '../../../tests/icons';
import { Brand } from '../brand';
import type { Result, Question, Answer } from '../model';
import '../room.css';
import './result.css';

type Score = Result & {
  title: string;
  exam_code: string;
  test_id: string;
  started_at: string;
  submitted_at: string | null;
};
type Item = Omit<Question, 'choices'> & {
  answered: boolean;
  answer: Answer | null;
  choices: { choices?: string[] } | null;
};
type Passage = {
  id: string;
  audio_id: string | null;
  prompt_md: string | null;
  questions: Item[];
};
type Review = {
  sections: { section_id: string; title: string; groups: Passage[] }[];
};
const states = ['ok', 'no', 'na', 'manual'];
const names = ['Đúng', 'Sai', 'Bỏ trống', 'Chấm riêng'];
function state(q: Item) {
  return !q.answered
    ? 2
    : q.is_correct === true
      ? 0
      : q.is_correct === false
        ? 1
        : 3;
}
function percent(n: number, total: number) {
  return total ? Math.round((100 * n) / total) : 0;
}
function elapsed(score: Score) {
  if (!score.submitted_at) return '';
  const s = Math.max(
    0,
    Math.floor(
      (Date.parse(score.submitted_at) - Date.parse(score.started_at)) / 1000,
    ),
  );
  return [
    s >= 3600 ? Math.floor(s / 3600) + ' giờ' : '',
    s >= 60 ? (Math.floor(s / 60) % 60) + ' phút' : '',
    (s % 60) + ' giây',
  ]
    .filter(Boolean)
    .join(' ');
}
export default function Page() {
  const { id } = useParams<{ id: string }>();
  return <Results key={id} id={id} />;
}
function Results({ id }: { id: string }) {
  const path = 'test-attempts/' + id;
  const [score, setScore] = useState<Score>(),
    [data, setData] = useState<Review>(),
    [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    async function load() {
      try {
        const result = await request<Score>(path + '/result');
        if (!live) return;
        setScore(result);
        if (result.status === 'graded') {
          const review = await request<Review>(path + '/review');
          if (live) setData(review);
        }
      } catch (e) {
        if (live)
          setError(e instanceof Error ? e.message : 'Không tải được kết quả.');
      }
    }
    void load();
    return () => {
      live = false;
    };
  }, [path]);
  const pending = score && score.status !== 'graded';
  return (
    <div className="examPage">
      <header className="examHeader">
        <div className="wrap">
          <Brand />
          <div className="center11">
            {score && (
              <>
                <span className="tag11">{score.exam_code}</span>
                <strong>{score.title}</strong>
              </>
            )}
          </div>
          <div className="right11">
            <button onClick={() => window.print()} disabled={!score}>
              In kết quả
            </button>
          </div>
        </div>
      </header>
      <main id="res">
        <a
          style={{
            float: 'right',
            margin: '0 0 8px 12px',
            fontWeight: 600,
            color: '#008568',
          }}
          href="/attempts/history"
        >
          Lịch sử làm bài →
        </a>
        <div style={{ clear: 'both' }} />
        {score && data ? (
          <Report path={path} score={score} data={data} />
        ) : (
          <article>
            <h1>{score?.title || 'Kết quả bài thi'}</h1>
            <p role="status">
              {error ||
                (pending
                  ? 'Bài đã nộp, đang chờ chấm điểm.'
                  : 'Đang tải kết quả…')}
            </p>
            {score?.sections.map((s) => (
              <p key={s.title}>
                {s.title} · {s.scaled_points ?? s.raw_points ?? 'Đang chấm'}
              </p>
            ))}
            {(error || pending) && (
              <button onClick={() => location.reload()}>Tải lại</button>
            )}
          </article>
        )}
        <a
          href={score ? '/tests/' + score.test_id : '/tests'}
          className="return12"
        >
          ← {score ? 'Quay lại đề thi' : 'Thư viện đề thi'}
        </a>
      </main>
    </div>
  );
}
function Report({
  score,
  data,
  path,
}: {
  score: Score;
  data: Review;
  path: string;
}) {
  const [filter, setFilter] = useState(-1),
    [index, setIndex] = useState<number>();
  const rows = data.sections.flatMap((s) =>
    s.groups.flatMap((g) =>
      g.questions.map((q) => ({ s, g, q, status: state(q) })),
    ),
  );
  const total = rows.length;
  if (!total) return <article>Không có câu hỏi để xem lại.</article>;
  const counts = states.map(
    (_, i) => rows.filter((r) => r.status === i).length,
  );
  const labels = counts[3] ? names : names.slice(0, 3);
  const nums = rows
    .map((_, i) => i)
    .filter((i) => filter === -1 || rows[i].status === filter);
  const current =
    index !== undefined && nums.includes(index)
      ? index
      : (nums.find((i) => rows[i].status === 1) ?? nums[0]);
  const { q, g, s, status } = rows[current];
  const multi = data.sections.length > 1;
  const bars = multi
    ? data.sections.map((section) => ({
        title: section.title,
        qs: section.groups.flatMap((group) => group.questions),
      }))
    : s.groups.map((group, i) => ({
        title: 'Nhóm câu ' + (i + 1),
        qs: group.questions,
      }));
  const a = (100 * counts[0]) / total,
    b = a + (100 * counts[1]) / total,
    c = b + (100 * counts[2]) / total;
  const max = score.sections.reduce((sum, x) => sum + x.max_points, 0);
  function jump(i: number) {
    setIndex(i);
    requestAnimationFrame(() =>
      document
        .getElementById('details')
        ?.scrollIntoView({ behavior: 'smooth' }),
    );
  }
  function step(delta: number) {
    jump(nums[(nums.indexOf(current) + delta + nums.length) % nums.length]);
  }
  return (
    <>
      <div className="r12 heading12">
        <div className="pair12">
          <div className="medal">{icon('cup')}</div>
          <div>
            <h1>Kết quả bài thi</h1>
            <div className="sub">
              {multi ? data.sections.length + ' phần' : s.title} · {total} câu
              hỏi
            </div>
          </div>
        </div>
        {!!counts[1] && (
          <button
            className="cta"
            onClick={() => {
              setFilter(1);
              jump(rows.findIndex((r) => r.status === 1));
            }}
          >
            {icon('read')} Xem lại {counts[1]} câu sai
          </button>
        )}
      </div>
      <article className="summary">
        <div
          className="ring"
          style={{
            background: `conic-gradient(#009776 ${a}%,#ff8274 ${a}% ${b}%,#dce6e4 ${b}% ${c}%,#ad94ff ${c}%)`,
          }}
        >
          <div>
            <strong>{Math.round(a)}%</strong>
            <small>Tỷ lệ đúng</small>
          </div>
        </div>
        <div className="score">
          <small>
            {score.scaled_score != null ? 'Điểm quy đổi' : 'Điểm bài thi'}
          </small>
          <h2>
            {score.scaled_score ??
              (score.overall_score == null
                ? '—'
                : score.overall_score + ' / ' + Number(max.toFixed(2)))}{' '}
            điểm
          </h2>
          <div className="sub">
            {icon('clock')}
            {elapsed(score)}
          </div>
        </div>
        <div className="stats">
          {labels.map((label, i) => (
            <div key={label} className={states[i]}>
              <b>{counts[i]}</b>
              <span>
                {i === 0
                  ? icon('check')
                  : i === 1
                    ? icon('close')
                    : i === 2
                      ? '–'
                      : '•'}
                {label}
              </span>
            </div>
          ))}
        </div>
      </article>
      <div className="panels">
        <article>
          <div className="r12">
            <h2>{multi ? 'Phân tích từng phần' : 'Phân tích bài thi'}</h2>
            <small>{multi ? 'Tỷ lệ đúng' : s.title}</small>
          </div>
          <div className="bars12">
            {bars.map(({ title, qs }, i) => {
              const correct = qs.filter((item) => state(item) === 0).length,
                pct = percent(correct, qs.length);
              return (
                <div key={i} className="line12">
                  <div className="r12">
                    <span>{title}</span>
                    <b>
                      {correct}/{qs.length} · {pct}%
                    </b>
                  </div>
                  <div className="bar12">
                    <div
                      style={{
                        width: pct + '%',
                        background:
                          pct < 60
                            ? '#ffa641'
                            : pct === 100
                              ? '#008568'
                              : '#00b592',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </article>
        <article>
          <h2>Danh sách câu hỏi</h2>
          <div className="filters">
            {['Tất cả', ...labels].map((label, i) => (
              <button
                key={label}
                disabled={i > 0 && !counts[i - 1]}
                aria-pressed={filter === i - 1}
                className={filter === i - 1 ? 'active' : ''}
                onClick={() => {
                  setIndex(undefined);
                  setFilter(i - 1);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="grid">
            {nums.map((i) => (
              <button
                key={i}
                aria-label={'Câu ' + (i + 1) + ' · ' + names[rows[i].status]}
                aria-current={i === current}
                className={
                  states[rows[i].status] + (i === current ? ' picked' : '')
                }
                onClick={() => jump(i)}
              >
                {i + 1}
              </button>
            ))}
          </div>
        </article>
      </div>
      <div className="r12 details" id="details">
        <h2>Đáp án và lời giải</h2>
        <div className="nav" hidden={nums.length < 2}>
          <button onClick={() => step(-1)}>← Trước</button>{' '}
          <button onClick={() => step(1)}>Tiếp →</button>
        </div>
      </div>
      <div className="review" key={q.id}>
        {(g.prompt_md || g.audio_id) && (
          <div className="pass">
            <span className="pill purple">
              {icon('read')}
              {s.title}
            </span>
            {g.audio_id && <Media path={path} id={g.audio_id} audio />}
            <p>{g.prompt_md}</p>
          </div>
        )}
        <div className="question">
          <div className="r12">
            <b>
              Câu {current + 1} / {total}
            </b>
            <span className={'pill ' + states[status]}>{names[status]}</span>
          </div>
          <h3>{q.prompt_md}</h3>
          {q.image_id && <Media path={path} id={q.image_id} />}
          {q.choices?.choices?.length ? (
            q.choices.choices.map((choice, i) => {
              const yes = q.correct_answer?.correctIndexes?.includes(i),
                chosen = q.answer?.indexes?.includes(i);
              return (
                <div
                  key={i}
                  className={
                    'choice ' +
                    (yes ? 'ok' : chosen && status === 1 ? 'no' : 'plain')
                  }
                >
                  <b>{String.fromCharCode(65 + i)}</b>
                  <span>{choice}</span>
                  <i>
                    {yes
                      ? chosen
                        ? 'Bạn chọn · Đúng'
                        : 'Đáp án đúng'
                      : chosen
                        ? 'Bạn chọn'
                        : ''}
                  </i>
                </div>
              );
            })
          ) : (
            <>
              <p>
                Bài làm của bạn ·{' '}
                {q.answer?.text || (q.answered ? 'Đã nộp' : 'Bỏ trống')}
              </p>
              {q.correct_answer?.acceptedAnswers?.length ? (
                <p>
                  Đáp án đúng · {q.correct_answer.acceptedAnswers.join(' / ')}
                </p>
              ) : null}
            </>
          )}
          <div className="explain">
            <b>Giải thích</b>
            <p>{q.explanation_md || 'Câu này chưa có lời giải.'}</p>
          </div>
        </div>
      </div>
    </>
  );
}
