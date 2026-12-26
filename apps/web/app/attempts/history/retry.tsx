import { useState } from 'react';
import { request } from '../../student/client';
import { Media } from '../../learn/[courseId]/practice';
import type { Question } from '../[id]/model';
import type { HistoryItem } from './model';
type Q = Question & {
  type: string;
  group: { prompt_md: string | null; audio_id: string | null };
};
type Session = { id: string; questions: Q[] };
type Result = {
  correct: number;
  total: number;
  pending: number;
  questions: { question_id: string; state: string }[];
};
type Key = Pick<Q, 'correct_answer' | 'explanation_md' | 'id'>;
export function Retry({ rows }: { rows: HistoryItem[] }) {
  const [row, choose] = useState(rows[0]),
    [session, set] = useState<Session>(),
    [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [i, next] = useState(0),
    [indexes, pick] = useState<number[]>([]),
    [text, type] = useState(''),
    [result, finish] = useState<Result>(),
    [keys, review] = useState<Key[]>([]),
    [saved, mark] = useState(false);
  const path = 'test-attempts/' + row.id,
    q = session?.questions[i],
    base = path + '/retry/' + session?.id;
  async function action(fn: () => Promise<void>) {
    if (busy) return;
    fail('');
    wait(true);
    try {
      await fn();
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Không thể lưu bài.');
    } finally {
      wait(false);
    }
  }
  async function begin() {
    const info = await request<{ id: string }>(path + '/retry', 'POST', {
      clientRequestId: crypto.randomUUID(),
    });
    set(await request<Session>(path + '/retry/' + info.id));
  }
  async function save() {
    if (!q) return;
    await request(
      base + '/answers/' + q.id,
      'PUT',
      q.choices
        ? { type: 'choice', indexes }
        : { type: 'text', text: text.trim() },
    );
    mark(true);
  }
  async function advance() {
    if (!session) return;
    if (i + 1 === session.questions.length) {
      const data = await request<{ result: Result }>(
        base + '/submit',
        'POST',
        {},
      );
      finish(data.result);
      try {
        const r = await request<{
          sections: { groups: { questions: Key[] }[] }[];
        }>(path + '/review');
        review(r.sections.flatMap((s) => s.groups.flatMap((g) => g.questions)));
      } catch {
        fail('Xem lời giải trong kết quả bài gốc.');
      }
    } else {
      next(i + 1);
      type('');
      pick([]);
      mark(false);
    }
    document.getElementById('pop13')?.scrollTo(0, 0);
  }
  return (
    <>
      {!session ? (
        <>
          <select
            aria-label="Chọn bài để ôn"
            disabled={busy}
            value={row.id}
            onChange={(e) => choose(rows[e.target.selectedIndex])}
          >
            {rows.map((r) => (
              <option key={r.id} value={r.id}>
                {new Date(r.submitted_at).toLocaleString('vi-VN')} · {r.title} ·{' '}
                {r.part}
              </option>
            ))}
          </select>
          <div className="msg13">
            {row.incorrect} câu sai · {row.unanswered} câu bỏ trống. Lượt ôn
            được chấm riêng và giữ nguyên điểm gốc.
          </div>
          <button
            className="go13"
            disabled={busy}
            onClick={() => action(begin)}
          >
            Bắt đầu ôn
          </button>
        </>
      ) : result ? (
        <>
          <div className="msg13">
            Đúng {result.correct}/{result.total} câu
            {result.pending ? ' · Chờ chấm ' + result.pending + ' câu' : ''}
          </div>
          {result.questions.map((v, j) => {
            const k = keys.find((a) => a.id === v.question_id),
              item = session.questions[j];
            return (
              <details key={v.question_id}>
                <summary>
                  Câu {j + 1} ·{' '}
                  {v.state === 'correct'
                    ? 'Đúng'
                    : v.state === 'incorrect'
                      ? 'Sai'
                      : v.state === 'pending'
                        ? 'Chờ chấm'
                        : 'Bỏ trống'}
                </summary>
                <p>{item.prompt_md}</p>
                <b>
                  {k?.correct_answer?.correctIndexes
                    ?.map((n) => item.choices?.[n])
                    .join(', ') ||
                    k?.correct_answer?.acceptedAnswers?.join(' / ')}
                </b>
                <p>{k?.explanation_md}</p>
              </details>
            );
          })}
          <a href={'/attempts/' + row.id + '/result'}>Xem bài gốc →</a>
        </>
      ) : (
        q && (
          <>
            <small>
              Câu {i + 1}/{session.questions.length}
            </small>
            {q.group.audio_id && (
              <Media path={path} id={q.group.audio_id} audio />
            )}
            {q.group.prompt_md && (
              <div className="pass13">{q.group.prompt_md}</div>
            )}
            <b>{q.prompt_md}</b>
            {q.image_id && <Media path={path} id={q.image_id} />}
            {q.choices ? (
              q.choices.map((v, n) => (
                <button
                  className="opt13"
                  key={n}
                  disabled={busy || saved}
                  aria-pressed={indexes.includes(n)}
                  onClick={() =>
                    pick(
                      q.subtype === 'single'
                        ? [n]
                        : indexes.includes(n)
                          ? indexes.filter((x) => x !== n)
                          : [...indexes, n],
                    )
                  }
                >
                  {String.fromCharCode(65 + n)}. {v}
                </button>
              ))
            ) : ['essay', 'fill_blank'].includes(q.type) ? (
              <textarea
                aria-label="Câu trả lời"
                value={text}
                maxLength={50000}
                disabled={busy || saved}
                onChange={(e) => type(e.target.value)}
              />
            ) : (
              <p>Chưa hỗ trợ trả lời dạng câu này trong lượt ôn.</p>
            )}
            {!saved && (
              <button
                className="go13"
                disabled={busy || (!text.trim() && !indexes.length)}
                onClick={() => action(save)}
              >
                Lưu đáp án
              </button>
            )}
            <button
              disabled={busy || (!saved && (!!text.trim() || !!indexes.length))}
              onClick={() => action(advance)}
            >
              {saved ? '' : 'Bỏ qua · '}
              {i + 1 === session.questions.length ? 'Nộp bài ôn' : 'Câu tiếp'}
            </button>
          </>
        )
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
