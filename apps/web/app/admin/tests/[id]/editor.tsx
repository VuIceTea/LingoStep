'use client';
import { useState, useRef, useEffect } from 'react';
import { Icon } from '../../icons';
import { Media } from './media';
import { count, question, request, type Structure, type Group } from './client';
import './structure.css';
const skills = [
  'listening',
  'reading',
  'writing',
  'speaking',
  'grammar',
  'vocabulary',
];
const group = (name: string): Group => ({ name, audio: null, qs: [] });
export default function Editor({ id }: { id: string }) {
  const [data, set] = useState<Structure>(),
    [busy, wait] = useState(false),
    [dirty, mark] = useState(false),
    [msg, report] = useState(''),
    [[i, j, k], select] = useState([0, 0, 0]),
    [mode, show] = useState(''),
    [answer, choose] = useState(-1);
  const modal = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let live = true;
    request<Structure>(id, 'load')
      .then((r) => {
        if (live) set(r);
      })
      .catch((e) => {
        if (live) report(e.message);
      });
    return () => {
      live = false;
    };
  }, [id]);
  useEffect(() => {
    if (!mode) return;
    modal.current?.showModal();
  }, [mode]);
  useEffect(() => {
    if (!msg || !data) return;
    const timer = setTimeout(() => report(''), 5500);
    return () => clearTimeout(timer);
  }, [msg, data]);
  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  if (!data) return <main>{msg || 'Đang tải cấu trúc đề…'}</main>;
  const d = data,
    parts = d.parts,
    p = parts[i],
    g = p?.groups[j],
    q = g?.qs[k],
    version = d.versions.find((x) => x.id === d.versionId),
    lock =
      d.archived || !d.supported || (!!version && version.status !== 'draft');
  const start =
    1 +
    parts.slice(0, i).reduce((s, x) => s + count(x), 0) +
    (p?.groups.slice(0, j).reduce((s, x) => s + x.qs.length, 0) || 0);
  function change(fn: (next: Structure, group: Group) => void) {
    if (lock) return;
    const next = structuredClone(d);
    fn(next, next.parts[i]?.groups[j]);
    set(next);
    mark(true);
  }
  function open(m: string) {
    choose(-1);
    show(m);
  }
  function close() {
    modal.current?.close();
    show('');
  }
  async function run(
    action: 'save' | 'clone' | 'load' | 'publish',
    vid = d.versionId,
  ) {
    if (busy) return;
    if (action === 'load' && dirty && !confirm('Bỏ các thay đổi chưa lưu?'))
      return;
    close();
    wait(true);
    try {
      if (action !== 'load') {
        if (!Number.isInteger(d.seconds) || d.seconds < 1)
          throw Error('Thời lượng phải lớn hơn 0.');
        for (const [a, x] of parts.entries()) {
          if (action === 'publish' && !x.groups.length)
            throw Error('Part ' + (a + 1) + ' chưa có nhóm.');
          for (const [b, y] of x.groups.entries()) {
            if (action === 'publish' && !y.qs.length)
              throw Error('Nhóm ' + (b + 1) + ' chưa có câu hỏi.');
            for (const [c, z] of y.qs.entries()) {
              if (
                !z.text.trim() ||
                z.correct < 0 ||
                z.answers.some((t) => !t.trim()) ||
                new Set(z.answers.map((t) => t.trim())).size !==
                  z.answers.length
              ) {
                select([a, b, c]);
                throw Error(
                  'Nhập câu hỏi, các lựa chọn khác nhau và chọn đáp án đúng.',
                );
              }
            }
          }
        }
        const result = await request<{ id: string }>(id, 'save', null, {
          versionId: action === 'clone' ? null : d.versionId,
          revision: action === 'clone' ? null : d.revision,
          seconds: d.seconds,
          parts,
        });
        vid = result.id;
      }
      const saved = await request<Structure>(id, 'load', vid);
      set(saved);
      mark(false);
      if (action === 'load') select([0, 0, 0]);
      else if (action === 'publish') {
        await request(id, 'publish', vid);
        set(await request<Structure>(id, 'load', vid));
        report('Đã xuất bản đề thi.');
      } else
        report(
          action === 'clone' ? 'Đã tạo phiên bản mới.' : 'Đã lưu bản nháp.',
        );
    } catch (e) {
      report((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function remove() {
    if (confirm('Xóa câu hỏi khỏi bản nháp?')) {
      change((_, y) => y.qs.splice(k, 1));
      select([i, j, Math.max(0, k - 1)]);
    }
  }
  const media = (preview = false) => (
    <Media
      key={(q?.image || '') + (g?.audio || '')}
      image={q?.image ?? null}
      audio={g?.audio ?? null}
      report={report}
      busy={wait}
      update={
        lock || preview
          ? undefined
          : (kind, value) =>
              change((_, y) => {
                if (kind === 'audio') y.audio = value;
                else y.qs[k].image = value;
              })
      }
    />
  );
  return (
    <main id="structure48">
      <fieldset disabled={busy}>
        <div className="flex48 soft48">
          <a href="/admin/tests">Quản lý đề thi</a> › Cấu trúc đề thi
        </div>
        <div className="title">
          <h1>{d.title}</h1>
          <div className="flex48">
            <button
              className="btn white"
              disabled={!q || !d.supported}
              onClick={() => open('Xem trước')}
            >
              <Icon n="eye" /> Xem trước
            </button>
            {!lock && (
              <button className="btn solid" onClick={() => run('save')}>
                <Icon n="check" /> Lưu bản nháp
              </button>
            )}
          </div>
        </div>
        <div className="strip48 flex48">
          <select
            aria-label="Phiên bản"
            value={d.versionId || ''}
            onChange={(e) => run('load', e.target.value)}
          >
            {!version && <option value="">Phiên bản 1</option>}
            {d.versions.map((x) => (
              <option key={x.id} value={x.id}>
                Phiên bản {x.version_no}
              </option>
            ))}
          </select>
          <span className="chip48">
            {version?.status === 'published'
              ? 'Đã xuất bản'
              : version?.status === 'archived' || d.archived
                ? 'Đã lưu trữ'
                : dirty
                  ? 'Chưa lưu'
                  : 'Bản nháp'}
          </span>
          <small>
            {parts.length} Part · {parts.reduce((s, x) => s + count(x), 0)} câu
            hỏi
          </small>
          <button
            className="b48"
            disabled={lock}
            onClick={() => open('Thời lượng')}
          >
            <Icon n="time" />
            {d.seconds} giây
          </button>
          <div className="flex48 end48">
            {!d.archived && d.supported && (
              <button className="b48" onClick={() => open('Tạo phiên bản')}>
                <Icon n="create" /> Tạo phiên bản
              </button>
            )}
            {!lock && (
              <button
                className="b48"
                disabled={!parts.length}
                onClick={() => open('Xuất bản')}
              >
                <Icon n="test" /> Xuất bản
              </button>
            )}
          </div>
        </div>
        {!d.supported ? (
          <p>
            Phiên bản có dạng câu hỏi hoặc chế độ chấm ngoài phạm vi trắc nghiệm
            một đáp án. Chỉnh sửa đã được khóa để bảo toàn dữ liệu.
          </p>
        ) : (
          <div className="grid48">
            <section className="card48 tree48">
              <div className="flex48">
                <h2>Cấu trúc đề</h2>
                {!lock && (
                  <button
                    className="b48 end48"
                    onClick={() => open('Thêm Part')}
                  >
                    <Icon n="create" /> Part
                  </button>
                )}
              </div>
              {parts.map((x, a) => (
                <div key={a}>
                  <button
                    className={'part48 ' + (i === a ? 'sel48' : '')}
                    onClick={() => select([a, 0, 0])}
                  >
                    <span className="num48">
                      {String(a + 1).padStart(2, '0')}
                    </span>
                    <b>
                      {x.name}
                      <small>
                        {x.groups.length} nhóm · {count(x)} câu
                      </small>
                    </b>
                    <span className="end48">
                      <Icon n={i === a ? 'down' : 'next'} />
                    </span>
                  </button>
                  {a === i && (
                    <>
                      {x.groups.map((y, b) => (
                        <button
                          key={b}
                          className={'group48 ' + (j === b ? 'sel48' : '')}
                          onClick={() => select([a, b, 0])}
                        >
                          <Icon n="layers" />
                          Nhóm {b + 1}
                          <span className="end48">{y.qs.length} câu</span>
                        </button>
                      ))}
                      {!lock && (
                        <button
                          className="group48"
                          onClick={() => open('Thêm nhóm')}
                        >
                          <Icon n="create" />
                          Thêm nhóm
                        </button>
                      )}
                    </>
                  )}
                </div>
              ))}
            </section>
            <section className="card48">
              {!p ? (
                <>
                  <h2>Chưa có Part nào</h2>
                  <p>Thêm Part đầu tiên để bắt đầu biên soạn đề.</p>
                </>
              ) : (
                <>
                  <div className="flex48">
                    <b style={{ color: '#00866b' }}>
                      Part {i + 1} · {p.name}
                    </b>
                    {!lock && (
                      <>
                        <button
                          className="b48"
                          onClick={() => open('Sửa Part')}
                        >
                          <Icon n="edit" />
                          Sửa Part
                        </button>
                        {g && (
                          <button
                            className="b48 end48"
                            onClick={() => {
                              change((_, y) => y.qs.push(question()));
                              select([i, j, g.qs.length]);
                            }}
                          >
                            <Icon n="create" />
                            Thêm câu hỏi
                          </button>
                        )}
                      </>
                    )}
                  </div>
                  {!g ? (
                    <p>Thêm nhóm câu hỏi cho Part này.</p>
                  ) : (
                    <>
                      <div className="flex48" style={{ marginTop: 12 }}>
                        <h2>
                          Nhóm {j + 1} · {g.name}
                        </h2>
                        {!lock && (
                          <button
                            className="b48"
                            aria-label="Sửa nhóm"
                            onClick={() => open('Sửa nhóm')}
                          >
                            <Icon n="edit" />
                          </button>
                        )}
                      </div>
                      {!q ? (
                        <p>Thêm câu hỏi để nhập đáp án, tải ảnh và audio.</p>
                      ) : (
                        <>
                          {media()}
                          <div className="bar48" />
                          <div className="tabs48">
                            {g.qs.map((_, c) => (
                              <button
                                key={c}
                                className={
                                  'b48 ' + (c === k ? 'current48' : '')
                                }
                                onClick={() => select([i, j, c])}
                              >
                                Câu {start + c}
                              </button>
                            ))}
                          </div>
                          <label className="caption48" htmlFor="qt">
                            Nội dung câu hỏi
                          </label>
                          <textarea
                            id="qt"
                            spellCheck={false}
                            rows={2}
                            readOnly={lock}
                            value={q.text}
                            onChange={(e) =>
                              change((_, y) => (y.qs[k].text = e.target.value))
                            }
                          />
                          <div
                            className="flex48"
                            style={{ margin: '15px 0 10px' }}
                          >
                            <h3>Đáp án</h3>
                            <small className="end48">
                              Chọn chữ cái để đánh dấu đáp án đúng
                            </small>
                          </div>
                          {q.answers.map((a, c) => (
                            <div
                              key={c}
                              className={
                                'ans48 ' + (q.correct === c ? 'good48' : '')
                              }
                            >
                              <button
                                className="let48"
                                disabled={lock}
                                aria-pressed={q.correct === c}
                                onClick={() =>
                                  change((_, y) => (y.qs[k].correct = c))
                                }
                              >
                                {String.fromCharCode(65 + c)}
                              </button>
                              <input
                                spellCheck={false}
                                aria-label={'Đáp án ' + (c + 1)}
                                readOnly={lock}
                                value={a}
                                placeholder="Nhập đáp án"
                                onChange={(e) =>
                                  change(
                                    (_, y) =>
                                      (y.qs[k].answers[c] = e.target.value),
                                  )
                                }
                              />
                              {q.correct === c && (
                                <>
                                  <small>Đáp án đúng</small>
                                  <Icon n="check" />
                                </>
                              )}
                            </div>
                          ))}
                          <label className="caption48" htmlFor="why">
                            Giải thích đáp án
                          </label>
                          <textarea
                            id="why"
                            rows={2}
                            readOnly={lock}
                            value={q.why}
                            onChange={(e) =>
                              change((_, y) => (y.qs[k].why = e.target.value))
                            }
                          />
                          {!lock && (
                            <button className="b48" onClick={remove}>
                              <Icon n="del" />
                              Xóa câu hỏi
                            </button>
                          )}
                        </>
                      )}
                    </>
                  )}
                </>
              )}
            </section>
          </div>
        )}
      </fieldset>
      {(busy || msg) && (
        <div className="notice48" role="status">
          {busy ? 'Đang xử lý…' : msg}
        </div>
      )}
      <dialog ref={modal} onCancel={() => show('')}>
        <div className="flex48">
          <h2>{mode}</h2>
          <button className="b48 end48" aria-label="Đóng" onClick={close}>
            <Icon n="close" />
          </button>
        </div>
        {mode === 'Xem trước' && q ? (
          <>
            {media(true)}
            <p>{q.text}</p>
            {q.answers.map((a, c) => (
              <button
                key={c}
                className={'ans48 ' + (answer === c ? 'good48' : '')}
                onClick={() => choose(c)}
              >
                {String.fromCharCode(65 + c)}. {a}
              </button>
            ))}
            {answer >= 0 && (
              <p>
                {answer === q.correct ? 'Chính xác!' : 'Chưa đúng.'} {q.why}
              </p>
            )}
          </>
        ) : mode === 'Xuất bản' || mode === 'Tạo phiên bản' ? (
          <>
            <p>
              {mode === 'Xuất bản'
                ? 'Lưu và khóa phiên bản này, thay thế bản đang xuất bản?'
                : 'Tạo bản nháp mới từ nội dung đang hiển thị?'}
            </p>
            <button
              className="btn solid"
              onClick={() => run(mode === 'Xuất bản' ? 'publish' : 'clone')}
            >
              {mode}
            </button>
          </>
        ) : (
          mode && (
            <form
              key={mode}
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget),
                  name = String(f.get('name')).trim(),
                  skill = String(f.get('skill'));
                if (!name) return;
                change((next, y) => {
                  if (mode === 'Thời lượng') next.seconds = Number(name);
                  if (mode === 'Thêm Part')
                    next.parts.push({ name, skill, groups: [] });
                  if (mode === 'Sửa Part')
                    Object.assign(next.parts[i], { name, skill });
                  if (mode === 'Thêm nhóm')
                    next.parts[i].groups.push(group(name));
                  if (mode === 'Sửa nhóm') y.name = name;
                });
                if (mode === 'Thêm Part') select([parts.length, 0, 0]);
                if (mode === 'Thêm nhóm') select([i, p.groups.length, 0]);
                close();
              }}
            >
              <label>
                {mode === 'Thời lượng'
                  ? 'Thời gian làm bài (giây)'
                  : mode.endsWith('Part')
                    ? 'Tên Part'
                    : 'Tiêu đề / nội dung chung cho học viên'}
              </label>
              {mode.endsWith('nhóm') ? (
                <textarea
                  name="name"
                  required
                  defaultValue={mode === 'Sửa nhóm' ? g.name : ''}
                />
              ) : (
                <input
                  name="name"
                  type={mode === 'Thời lượng' ? 'number' : 'text'}
                  min={1}
                  maxLength={200}
                  required
                  defaultValue={
                    mode === 'Thời lượng'
                      ? d.seconds
                      : mode === 'Sửa Part'
                        ? p.name
                        : ''
                  }
                />
              )}
              {mode.endsWith('Part') && (
                <label>
                  Kỹ năng
                  <select
                    name="skill"
                    defaultValue={mode === 'Sửa Part' ? p.skill : 'listening'}
                  >
                    {skills.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
              )}
              <button className="btn solid">Xác nhận</button>
            </form>
          )
        )}
      </dialog>
    </main>
  );
}
