'use client';
import { useEffect, useState } from 'react';
import { request } from '../../student/client';
import { clock } from './player';
export type PracticeTest = {
  id: string;
  testVersions: { testSections: { id: string; title: string }[] }[];
};
type Question = {
  id: string;
  prompt_md: string;
  image_id: string | null;
  choices: string[] | null;
  subtype: string;
};
type Attempt = {
  id: string;
  deadline_at: string;
  sections: {
    title: string;
    questionGroups: {
      id: string;
      prompt_md: string | null;
      audio_id: string | null;
      questions: Question[];
    }[];
  }[];
};
function Media({
  path,
  id,
  audio = false,
}: {
  path: string;
  id: string;
  audio?: boolean;
}) {
  const [url, set] = useState('');
  useEffect(() => {
    request<{ url: string }>(path + '/media/' + id + '/url')
      .then((r) => set(r.url))
      .catch(() => set('error'));
  }, [id, path]);
  return !url ? null : url === 'error' ? (
    <p>Tệp không khả dụng</p>
  ) : audio ? (
    <audio controls src={url} />
  ) : (
    <img src={url} alt="Hình minh họa câu hỏi" />
  );
}
export function Practice({
  test,
  active,
  library,
}: {
  library?: {
    id: string;
    sectionId?: string;
    resume?: string;
    finished: () => void;
  };
  test?: PracticeTest | null;
  active: (v: boolean) => void;
}) {
  const [attempt, set] = useState<Attempt>(),
    [busy, wait] = useState(false),
    [msg, say] = useState(''),
    [seconds, tick] = useState(0),
    [answers, change] = useState<Record<string, number[] | string>>({}),
    [result, score] = useState('');
  const path = 'test-attempts/' + attempt?.id;
  useEffect(() => {
    if (!attempt) return;
    function update() {
      tick(
        Math.max(
          0,
          Math.ceil((Date.parse(attempt!.deadline_at) - Date.now()) / 1000),
        ),
      );
    }
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [attempt]);
  async function run(fn: () => Promise<void>) {
    wait(true);
    say('');
    try {
      await fn();
    } catch (e) {
      say(e instanceof Error ? e.message : 'Không tải được bài luyện tập.');
    } finally {
      wait(false);
    }
  }
  async function launch() {
    if (!library) return;
    const id =
      library.resume ??
      (
        await request<{ id: string }>('test-attempts', 'POST', {
          ...(library.sectionId
            ? { mode: 'practice', sectionId: library.sectionId }
            : { mode: 'full' }),
          testId: library.id,
          clientRequestId: crypto.randomUUID(),
        })
      ).id;
    const data = await request<
      Attempt & {
        answers: {
          question_id: string;
          answer: { indexes?: number[]; text?: string };
        }[];
      }
    >('test-attempts/' + id + '/resume');
    change(
      Object.fromEntries(
        data.answers.map((a) => [
          a.question_id,
          a.answer.indexes ?? a.answer.text ?? '',
        ]),
      ),
    );
    set(data);
    active(true);
    score('');
  }
  async function start(sectionId: string) {
    const a = await request<{ id: string }>('test-attempts', 'POST', {
      testId: test!.id,
      mode: 'practice',
      sectionId,
      clientRequestId: crypto.randomUUID(),
    });
    set(await request<Attempt>('test-attempts/' + a.id + '/content'));
    active(true);
    score('');
    change({});
  }
  async function submit() {
    if (seconds) {
      for (const [id, value] of Object.entries(answers)) {
        if (typeof value === 'string' && value.trim())
          await request(path + '/answers/' + id, 'PUT', {
            type: 'text',
            text: value,
          });
      }
      await request(path + '/submit', 'POST', {});
    } else await request(path + '/expire', 'POST', {});
    const r = await request<{
      overall_score: number | null;
      scaled_score: number | null;
    }>(path + '/result');
    score(
      r.overall_score == null
        ? 'Đã nộp bài · Đang chấm điểm'
        : 'Kết quả: ' +
            ((library && !library.sectionId ? r.scaled_score : null) ??
              r.overall_score) +
            ' điểm',
    );
    set(undefined);
    active(false);
    library?.finished();
  }
  function save(q: Question, value: number[] | string) {
    return run(async () => {
      await request(
        path + '/answers/' + q.id,
        'PUT',
        typeof value === 'string'
          ? { type: 'text', text: value }
          : { type: 'choice', indexes: value },
      );
      change({ ...answers, [q.id]: value });
      say('Đã lưu câu trả lời.');
    });
  }
  const sections = test?.testVersions[0]?.testSections;
  return (
    <div className="practice8">
      {!library && <h3>Luyện tập</h3>}
      {result && <p>{result}</p>}
      {!attempt ? (
        library ? (
          !result && (
            <button
              className="green6"
              disabled={busy}
              onClick={() => run(launch)}
            >
              {busy
                ? 'Đang tải…'
                : library.resume
                  ? 'Tiếp tục làm bài'
                  : 'Bắt đầu làm bài'}
            </button>
          )
        ) : sections?.length ? (
          <>
            <p>Chọn phần để bắt đầu tính giờ.</p>
            {sections.map((s) => (
              <button
                className="answer8"
                key={s.id}
                disabled={busy}
                onClick={() => run(() => start(s.id))}
              >
                {s.title}
              </button>
            ))}
          </>
        ) : (
          <p>Bài học này chưa có đề luyện tập.</p>
        )
      ) : (
        <>
          <p>Thời gian còn lại · {clock(seconds)}</p>
          {attempt.sections.map((s) =>
            s.questionGroups.map((g) => (
              <article key={g.id}>
                {g.prompt_md && <p>{g.prompt_md}</p>}
                {g.audio_id && <Media audio path={path} id={g.audio_id} />}
                {g.questions.map((q) => (
                  <div key={q.id}>
                    <p>{q.prompt_md}</p>
                    {q.image_id && <Media path={path} id={q.image_id} />}
                    {q.choices ? (
                      q.choices.map((v, k) => {
                        const list = (answers[q.id] || []) as number[],
                          selected = list.includes(k);
                        return (
                          <button
                            className={'answer8 ' + (selected ? 'active8' : '')}
                            aria-pressed={selected}
                            key={k}
                            disabled={busy || !seconds}
                            onClick={() =>
                              save(
                                q,
                                q.subtype === 'single'
                                  ? [k]
                                  : selected && list.length > 1
                                    ? list.filter((n) => n !== k)
                                    : [...new Set([...list, k])],
                              )
                            }
                          >
                            {String.fromCharCode(65 + k)}. {v}
                          </button>
                        );
                      })
                    ) : (
                      <>
                        <textarea
                          aria-label="Câu trả lời"
                          disabled={busy || !seconds}
                          value={(answers[q.id] as string) || ''}
                          onChange={(e) =>
                            change({ ...answers, [q.id]: e.target.value })
                          }
                        />
                        <button
                          disabled={busy || !seconds}
                          onClick={() => save(q, answers[q.id] || '')}
                        >
                          Lưu câu trả lời
                        </button>
                      </>
                    )}
                  </div>
                ))}
              </article>
            )),
          )}
          <button
            className="green8"
            disabled={busy}
            onClick={() => run(submit)}
          >
            {seconds ? 'Nộp bài' : 'Xem kết quả khi hết giờ'}
          </button>
        </>
      )}
      <p role="status">{msg}</p>
    </div>
  );
}
