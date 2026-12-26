'use client';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { request } from '../../student/client';
import { icon, badge } from '../../tests/icons';
import { Media } from '../../learn/[courseId]/practice';
import { Brand } from './brand';
import {
  duration,
  encode,
  present,
  reviewPaper,
  type Clock,
  type Value,
  type Result,
  type Paper,
} from './model';
import './room.css';

type Modal = 'exit' | 'confirm' | 'flags' | 'result';
const letter = (k: number) => String.fromCharCode(65 + k);
const images: Record<string, Parameters<typeof badge>[0]> = {
  listening: 'listen',
  reading: 'read',
  writing: 'write',
  speaking: 'speak',
};
export default function Page() {
  const { id } = useParams<{ id: string }>();
  return <Room key={id} id={id} />;
}
function Room({ id }: { id: string }) {
  const path = 'test-attempts/' + id,
    storage = 'lingostep:exam:' + id;
  const [paper, setPaper] = useState<Paper>(),
    [result, setResult] = useState<Result>(),
    [values, setValues] = useState<Record<string, Value>>({}),
    [flags, mark] = useState<string[]>([]),
    [index, setIndex] = useState(0),
    [seconds, tick] = useState<number | null>(null),
    [busy, wait] = useState(false),
    [status, say] = useState('Đã đồng bộ'),
    [error, warn] = useState(''),
    [saveError, saveWarn] = useState(''),
    [modal, view] = useState<Modal>(),
    [locked, lock] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    revision = useRef(0),
    pending = useRef(new Map<string, Value>()),
    inflight = useRef<Promise<void> | null>(null),
    delay = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    closing = useRef(false),
    deadline = useRef<number | null>(null);
  const flat =
    paper?.sections.flatMap((s) =>
      s.questionGroups.flatMap((g, gi) =>
        g.questions.map((q) => ({ s, g, q, gi })),
      ),
    ) || [];
  const current = flat[index],
    total = flat.length,
    done = flat.filter((x) => present(values[x.q.id])).length;
  const back = paper?.test_id ? '/tests/' + paper.test_id : '/tests';
  function popup(m: Modal) {
    view(m);
    if (!dialog.current?.open) dialog.current?.showModal();
  }
  function install(data: Paper) {
    revision.current = data.revision;
    setPaper(data);
    setValues(
      Object.fromEntries(
        data.answers.map((a) => [
          a.question_id,
          a.answer.indexes ?? a.answer.text ?? '',
        ]),
      ),
    );
    const items = data.sections.flatMap((s) =>
      s.questionGroups.flatMap((g) => g.questions),
    );
    let position = items.findIndex(
      (q) => !data.answers.some((a) => a.question_id === q.id),
    );
    try {
      const saved = JSON.parse(localStorage.getItem(storage) || '{}');
      if (Array.isArray(saved.flags))
        mark(saved.flags.filter((f: string) => items.some((q) => q.id === f)));
      if (
        Number.isInteger(saved.index) &&
        saved.index >= 0 &&
        saved.index < items.length
      )
        position = saved.index;
    } catch {}
    setIndex(Math.max(0, position));
  }
  function sync(t: Clock) {
    deadline.current =
      t.remaining_ms === null ? null : performance.now() + t.remaining_ms;
    tick(t.remaining_ms === null ? null : Math.ceil(t.remaining_ms / 1000));
  }
  async function results() {
    const r = await request<Result>(path + '/result');
    setResult(r);
    lock(true);
    popup('result');
  }
  useEffect(() => {
    let live = true;
    async function init() {
      if (!/^[\da-f-]{36}$/i.test(id)) throw Error('Mã lượt thi không hợp lệ.');
      const t = await request<Clock>(path + '/time');
      if (!live) return;
      if (!t.can_answer) {
        await request(path + '/expire', 'POST', {});
        if (live) await results();
        return;
      }
      const data = await request<Paper>(path + '/resume');
      if (!live) return;
      install(data);
      sync(await request<Clock>(path + '/time'));
    }
    init().catch((e) => {
      if (live) warn(e.message);
    });
    function prevent(e: BeforeUnloadEvent) {
      if (pending.current.size && !closing.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener('beforeunload', prevent);
    return () => {
      live = false;
      clearTimeout(delay.current);
      window.removeEventListener('beforeunload', prevent);
    };
  }, [id]);
  function flush(): Promise<void> {
    clearTimeout(delay.current);
    if (inflight.current) return inflight.current;
    const work = async () => {
      while (pending.current.size) {
        const batch = Array.from(pending.current).slice(0, 25);
        const data = await request<{ revision: number }>(
          path + '/answers',
          'PATCH',
          {
            revision: revision.current,
            answers: batch.map(([questionId, v]) => ({
              questionId,
              answer: encode(v),
            })),
          },
        );
        revision.current = data.revision;
        for (const [key, v] of batch)
          if (pending.current.get(key) === v) pending.current.delete(key);
      }
      saveWarn('');
      say('Đã lưu đáp án');
    };
    inflight.current = work()
      .catch((e) => {
        saveWarn('Chưa lưu được đáp án. ' + e.message);
        say('Chưa đồng bộ');
        throw e;
      })
      .finally(() => {
        inflight.current = null;
      });
    return inflight.current;
  }
  function save(v: Value) {
    if (locked || busy || !current) return;
    const key = current.q.id;
    setValues((prev) => ({ ...prev, [key]: v }));
    pending.current.set(key, v);
    say('Đang lưu…');
    clearTimeout(delay.current);
    delay.current = setTimeout(
      () => void flush().catch(() => {}),
      typeof v === 'string' ? 400 : 40,
    );
  }
  async function finish(expired = false) {
    if (closing.current || result) return;
    closing.current = true;
    wait(true);
    warn('');
    try {
      if (!expired) await flush();
      else {
        lock(true);
        clearTimeout(delay.current);
        await inflight.current?.catch(() => {});
      }
      const r = await request<{ status: string }>(
        path + (expired ? '/expire' : '/submit'),
        'POST',
        {},
      );
      if (r.status === 'in_progress') {
        sync(await request<Clock>(path + '/time'));
        lock(false);
        return;
      }
      if (pending.current.size)
        saveWarn(
          'Hết giờ trước khi lưu xong. Chỉ đáp án máy chủ đã nhận được tính điểm.',
        );
      await results();
    } catch {
      dialog.current?.close();
      warn(
        expired
          ? 'Chưa nhận được kết quả. Đang thử lại…'
          : 'Chưa xác nhận được việc nộp bài. Kiểm tra kết nối và thử lại.',
      );
    } finally {
      wait(false);
      closing.current = false;
    }
  }
  useEffect(() => {
    if (!paper || result) return;
    let last = 0;
    function update() {
      if (deadline.current === null) return;
      const remaining = Math.max(
        0,
        Math.ceil((deadline.current - performance.now()) / 1000),
      );
      tick(remaining);
      if (!remaining && Date.now() - last > 5000) {
        last = Date.now();
        void finish(true);
      }
    }
    async function resync() {
      if (document.hidden || closing.current) return;
      try {
        const t = await request<Clock>(path + '/time');
        if (!t.can_answer) void finish(true);
        else sync(t);
      } catch {}
    }
    const timer = setInterval(update, 250),
      refresh = setInterval(resync, 30000);
    document.addEventListener('visibilitychange', resync);
    return () => {
      clearInterval(timer);
      clearInterval(refresh);
      document.removeEventListener('visibilitychange', resync);
    };
  }, [paper, result]);
  useEffect(() => {
    if (!paper) return;
    try {
      localStorage.setItem(storage, JSON.stringify({ index, flags }));
    } catch {}
  }, [index, flags, paper]);
  function go(k: number) {
    if (k < 0 || k >= total) return;
    dialog.current?.close();
    if (pending.current.size && !locked) void flush().catch(() => {});
    const same = current?.g.id === flat[k].g.id;
    setIndex(k);
    if (innerWidth <= 740) {
      if (same) document.getElementById('right11')?.scrollIntoView();
      else scrollTo(0, 0);
    }
  }
  function pick(k: number) {
    if (!current || !current.q.choices?.[k] || busy || locked) return;
    const v = values[current.q.id],
      a = Array.isArray(v) ? v : [];
    save(
      a.includes(k)
        ? a.filter((x) => x !== k)
        : current.q.subtype === 'single'
          ? [k]
          : [...a, k].sort((a, b) => a - b),
    );
  }
  function flag() {
    if (!current || locked) return;
    const key = current.q.id;
    mark((old) =>
      old.includes(key) ? old.filter((f) => f !== key) : [...old, key],
    );
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        modal ||
        busy ||
        !current ||
        (e.target as Element)?.closest('input,textarea,select,audio')
      )
        return;
      if (/^[a-d]$/i.test(e.key)) pick(e.key.toUpperCase().charCodeAt(0) - 65);
      if (e.key === 'ArrowLeft') go(index - 1);
      if (e.key === 'ArrowRight') go(index + 1);
      if (e.key.toLowerCase() === 'f') flag();
    }
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  });
  async function leave() {
    if (!locked && pending.current.size) {
      try {
        await flush();
      } catch {
        dialog.current?.close();
        return;
      }
    }
    location.assign(back);
  }
  async function review() {
    try {
      const data = await request<Parameters<typeof reviewPaper>[0]>(
        path + '/review',
      );
      install(reviewPaper(data, paper));
      dialog.current?.close();
      setIndex(0);
    } catch {
      warn('Không tải được đáp án. Vui lòng thử lại.');
    }
  }
  const time = locked ? 'Đã nộp' : seconds === null ? '—' : duration(seconds);
  const links = (type: 'flags' | 'missing') => (
    <div className="flex11">
      {flat.map(
        ({ q }, k) =>
          (type === 'flags'
            ? flags.includes(q.id)
            : !present(values[q.id])) && (
            <button className="secondary11" key={q.id} onClick={() => go(k)}>
              Câu {k + 1}
            </button>
          ),
      )}
    </div>
  );
  const q = current?.q,
    g = current?.g,
    s = current?.s,
    val = q && values[q.id],
    flagged = q && flags.includes(q.id);
  const groups = s?.questionGroups.filter((x) => x.questions.length) || [];
  const start = flat.findIndex((x) => x.g === g),
    sectionName = s?.skill
      ? s.skill[0].toUpperCase() + s.skill.slice(1) + ' · ' + s.title
      : s?.title;
  const saveLabel = (
    <span className="flex11 green11" id="saved11" role="status">
      {icon('cloud')}
      {locked ? 'Đã nộp bài' : status}
    </span>
  );
  const submit = (
    <button
      className="primary11 submit11"
      disabled={busy}
      onClick={() => popup(result ? 'result' : 'confirm')}
    >
      {icon('send')}
      {result ? 'Xem kết quả' : 'Nộp bài'}
    </button>
  );
  return (
    <div className="examPage">
      <header className="examHeader">
        <div className="wrap">
          <Brand />
          <div className="center11">
            {paper?.exam_code && (
              <span className="tag11">{paper.exam_code}</span>
            )}
            <strong>{paper?.title || 'Phòng thi'}</strong>
          </div>
          <div className="right11">
            <button
              aria-label="Toàn màn hình"
              onClick={() =>
                document.fullscreenElement
                  ? document.exitFullscreen()
                  : document.documentElement.requestFullscreen?.()
              }
            >
              {icon('expand')}
            </button>
            <button
              id="exit11"
              onClick={() => (result ? leave() : popup('exit'))}
            >
              {icon('close')} Thoát
            </button>
          </div>
        </div>
      </header>
      <main id="room11">
        {error && (
          <p className="error11" role="alert">
            {error} <button onClick={() => location.reload()}>Tải lại</button>
          </p>
        )}
        {saveError && (
          <p className="error11" role="alert">
            {saveError}{' '}
            {!locked && (
              <button onClick={() => void flush().catch(() => {})}>
                Thử lưu lại
              </button>
            )}
          </p>
        )}
        {current && q && s && g ? (
          <>
            <div className="flex11 between11 top11">
              <div className="flex11">
                <b className="round11">
                  {badge(images[s.skill?.toLowerCase()] || 'full')}
                </b>
                <div>
                  <h1>{sectionName}</h1>
                  <p className="muted11">
                    {total} câu hỏi · {paper?.sections.length} phần
                  </p>
                </div>
              </div>
              {saveLabel}
            </div>
            <div className="mini11">
              <strong>{time}</strong>
              <button
                onClick={() =>
                  document.getElementById('aside11')?.scrollIntoView()
                }
              >
                {icon('list')}
                {done}/{total} câu
              </button>
              <button onClick={() => popup(result ? 'result' : 'confirm')}>
                {result ? 'Kết quả' : 'Nộp bài'}
              </button>
            </div>
            <div className="layout11">
              <div>
                <section className="card11">
                  <div className="flex11 between11 actions11">
                    {groups.length <= 4 ? (
                      <div className="flex11 tabs11">
                        {groups.map((item, k) => (
                          <button
                            key={item.id}
                            aria-pressed={item === g}
                            onClick={() =>
                              go(flat.findIndex((x) => x.g === item))
                            }
                          >
                            {item.audio_id
                              ? 'Bài nghe'
                              : item.prompt_md
                                ? 'Bài đọc'
                                : 'Nhóm'}{' '}
                            {k + 1}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <select
                        aria-label="Nhóm câu hỏi"
                        value={g.id}
                        onChange={(e) =>
                          go(flat.findIndex((x) => x.g.id === e.target.value))
                        }
                      >
                        {groups.map((item, k) => (
                          <option key={item.id} value={item.id}>
                            Nhóm câu hỏi {k + 1}
                          </option>
                        ))}
                      </select>
                    )}
                    <span className="muted11">
                      Câu {start + 1} – {start + g.questions.length}
                    </span>
                  </div>
                  <div className="pair11 sheet11">
                    <div className="left11" key={g.id}>
                      <span className="tag11 purple11">
                        {icon(g.audio_id ? 'listen' : 'read')}
                        {g.audio_id
                          ? 'Bài nghe'
                          : g.prompt_md
                            ? 'Bài đọc'
                            : 'Thông tin bài thi'}
                      </span>
                      {g.audio_id && (
                        <Media path={path} id={g.audio_id} audio />
                      )}
                      <div className="letter11" lang="en">
                        {g.prompt_md ||
                          (!g.audio_id && !q.image_id ? s.title : '')}
                      </div>
                      {q.image_id && (
                        <Media key={q.image_id} path={path} id={q.image_id} />
                      )}
                      {!g.prompt_md && !q.image_id && !g.audio_id && (
                        <p className="muted11">
                          {q.choices
                            ? q.subtype === 'single'
                              ? 'Chọn một đáp án đúng.'
                              : 'Chọn các đáp án phù hợp.'
                            : 'Nhập câu trả lời vào ô bên cạnh.'}
                        </p>
                      )}
                    </div>
                    <div className="rightq11" id="right11">
                      <div className="flex11 between11">
                        <strong className="number11">
                          Câu {index + 1} / {total}
                        </strong>
                        <button
                          id="flag11"
                          disabled={locked}
                          aria-pressed={!!flagged}
                          onClick={flag}
                        >
                          {icon('flag')}
                          {flagged ? 'Đã đánh dấu' : 'Đánh dấu'}
                        </button>
                      </div>
                      <h3 className="question11" lang="en">
                        {q.prompt_md}
                      </h3>
                      {q.choices ? (
                        <div lang="en">
                          {q.choices.map((text, k) => {
                            const selected =
                                Array.isArray(val) && val.includes(k),
                              correct =
                                q.correct_answer?.correctIndexes?.includes(k);
                            return (
                              <button
                                key={k}
                                disabled={busy || locked}
                                className={
                                  'choice11 ' +
                                  (correct
                                    ? 'correct11'
                                    : locked &&
                                        selected &&
                                        q.is_correct === false
                                      ? 'wrong11'
                                      : '')
                                }
                                aria-pressed={selected}
                                onClick={() => pick(k)}
                              >
                                <b>{letter(k)}</b>
                                {text}
                                {(correct || (!locked && selected)) &&
                                  icon('check')}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <textarea
                          aria-label="Câu trả lời"
                          maxLength={50000}
                          value={typeof val === 'string' ? val : ''}
                          disabled={busy || locked}
                          onChange={(e) => save(e.target.value)}
                          placeholder="Nhập câu trả lời…"
                        />
                      )}
                      {locked && result && (
                        <div className="explain11">
                          {q.correct_answer?.correctIndexes
                            ? 'Đáp án đúng: ' +
                              q.correct_answer.correctIndexes
                                .map(letter)
                                .join(', ')
                            : q.correct_answer?.acceptedAnswers?.join(' / ')}
                          <p>{q.explanation_md}</p>
                        </div>
                      )}
                      <div className="nav11">
                        <button
                          className="secondary11"
                          disabled={index === 0}
                          onClick={() => go(index - 1)}
                        >
                          {icon('back')} Câu trước
                        </button>
                        <button
                          className="primary11"
                          onClick={() =>
                            index + 1 === total
                              ? popup(result ? 'result' : 'confirm')
                              : go(index + 1)
                          }
                        >
                          {index + 1 === total ? 'Xem lại' : 'Câu tiếp'}{' '}
                          {icon('arrow')}
                        </button>
                      </div>
                    </div>
                  </div>
                </section>
                <p className="hint11">
                  Phím tắt　 A – D chọn đáp án　 ·　 ← → chuyển câu　 ·　 F đánh
                  dấu
                </p>
              </div>
              <aside id="aside11" className="card11 panel11">
                <div className="timer11 flex11 between11">
                  <div>
                    <span className="muted11">
                      {locked ? 'Trạng thái' : 'Thời gian còn lại'}
                    </span>
                    <strong
                      style={{
                        color:
                          !locked && seconds !== null && seconds < 120
                            ? '#bd3726'
                            : undefined,
                      }}
                    >
                      {time}
                    </strong>
                  </div>
                  <b className="face11">{icon('clock')}</b>
                </div>
                <div className="flex11 between11">
                  <h2>Tiến độ</h2>
                  <strong className="green11" id="count11">
                    {done} / {total} câu
                  </strong>
                </div>
                <div className="track11">
                  <div style={{ width: (100 * done) / total + '%' }} />
                </div>
                {paper && paper.sections.length > 1 && (
                  <select
                    aria-label="Chuyển phần thi"
                    value={s.id}
                    onChange={(e) =>
                      go(flat.findIndex((x) => x.s.id === e.target.value))
                    }
                  >
                    {paper.sections.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.title}
                      </option>
                    ))}
                  </select>
                )}
                <h2>Danh sách câu hỏi</h2>
                <div id="grid11" className="nums11">
                  {flat.map(({ q: item }, k) => (
                    <button
                      key={item.id}
                      aria-current={k === index}
                      className={
                        (present(values[item.id]) ? 'answered11 ' : '') +
                        (flags.includes(item.id) ? 'flagged11' : '')
                      }
                      onClick={() => go(k)}
                    >
                      {k + 1}
                    </button>
                  ))}
                </div>
                <div className="legend11">
                  <span className="flex11">
                    <b className="dot11" />
                    Đã trả lời
                  </span>
                  <span className="flex11">
                    <b className="dot11" style={{ background: '#d4dfdb' }} />
                    Chưa làm
                  </span>
                  <button onClick={() => popup('flags')}>
                    <b className="dot11" style={{ background: '#f7992c' }} />
                    Đánh dấu ({flags.length})
                  </button>
                </div>
                {submit}
              </aside>
            </div>
          </>
        ) : result ? (
          submit
        ) : (
          !error && (
            <p>{paper ? 'Đề chưa có câu hỏi.' : 'Đang tải phòng thi…'}</p>
          )
        )}
        <dialog
          id="modal11"
          ref={dialog}
          onClose={() => view(undefined)}
          onCancel={(e) => {
            if (busy) e.preventDefault();
          }}
        >
          <div className="flex11 between11">
            <h2>
              {modal === 'confirm'
                ? 'Kiểm tra trước khi nộp'
                : modal === 'flags'
                  ? 'Câu đã đánh dấu'
                  : modal === 'exit'
                    ? 'Thoát phòng thi?'
                    : 'Kết quả bài thi'}
            </h2>
            <button
              disabled={busy}
              aria-label="Đóng"
              onClick={() => dialog.current?.close()}
            >
              {icon('close')}
            </button>
          </div>
          {modal === 'flags' &&
            (flags.length ? (
              links('flags')
            ) : (
              <p>Chưa có câu nào được đánh dấu.</p>
            ))}
          {modal === 'confirm' && (
            <>
              <p>
                Đã trả lời{' '}
                <b>
                  {done}/{total} câu
                </b>
                . Còn {total - done} câu chưa làm.
              </p>
              {links('missing')}
              {!!flags.length && (
                <>
                  <p>Câu đã đánh dấu</p>
                  {links('flags')}
                </>
              )}
              <button
                className="primary11 submit11"
                disabled={busy}
                onClick={() => finish()}
              >
                {busy ? 'Đang nộp…' : 'Xác nhận nộp bài'}
              </button>
            </>
          )}
          {modal === 'exit' && (
            <>
              <p>
                Đáp án sẽ được lưu trước khi thoát. Đồng hồ vẫn tiếp tục chạy.
              </p>
              <button className="primary11" onClick={leave} disabled={busy}>
                Lưu và thoát
              </button>
            </>
          )}
          {modal === 'result' && result && (
            <>
              {saveError && <p className="error11">{saveError}</p>}
              <p>
                <strong>
                  {result.overall_score === null
                    ? 'Đã nộp bài · Đang chấm điểm'
                    : 'Kết quả: ' +
                      (result.scaled_score ?? result.overall_score) +
                      ' điểm'}
                </strong>
              </p>
              {result.sections.map((row, j) => (
                <p key={j}>
                  {row.title} ·{' '}
                  {row.scaled_points ??
                    (row.raw_points === null
                      ? 'Đang chấm'
                      : row.raw_points + ' / ' + row.max_points)}
                </p>
              ))}
              <a className="primary11" href={`/attempts/${id}/result`}>
                Xem kết quả chi tiết →
              </a>
              <div className="flex11">
                {result.status === 'graded' && (
                  <button className="secondary11" onClick={review}>
                    Xem đáp án
                  </button>
                )}
                <a href={back}>Quay lại đề thi →</a>
              </div>
            </>
          )}
        </dialog>
      </main>
    </div>
  );
}
