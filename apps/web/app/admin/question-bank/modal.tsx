import { useState, useEffect, useRef, type FormEvent } from 'react';
import { Icon } from '../icons';
import { Badge, Dropdown } from './dropdown';
import { skills, kinds, levels, code, request, type Row } from './client';
import type { Question } from '../tests/[id]/client';
export type Mode = 'add' | 'edit' | 'detail' | 'draft';
const letter = (i: number) => String.fromCharCode(65 + i);
function keyText(q: Question) {
  if (q.kind === 'fill_blank') return q.answers.join(' | ');
  if (q.correct === null) return '';
  return (Array.isArray(q.correct) ? q.correct : [q.correct])
    .map(letter)
    .join(', ');
}
export default function Modal({
  mode,
  row,
  selected,
  exams,
  close,
  saved,
  toggle,
  reorder,
}: {
  mode: Mode;
  row?: Row;
  selected: Row[];
  exams: Record<string, string>;
  close: () => void;
  saved: (r: Row) => void;
  toggle: (r: Row) => void;
  reorder: (rows: Row[]) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    q = row?.content;
  const [tab, show] = useState(mode),
    [busy, wait] = useState(false),
    [error, fail] = useState('');
  const [exam, category] = useState(
      row?.exam_type_id || Object.keys(exams)[0] || '',
    ),
    [skill, setSkill] = useState(row?.skill || 'reading'),
    [level, setLevel] = useState(row?.difficulty || 'easy'),
    [kind, setKind] = useState<string>(q?.kind || 'single');
  const [options, setOptions] = useState(
      q?.kind === 'fill_blank' ? '' : q?.answers.join('\n') || '',
    ),
    [answer, setAnswer] = useState(q ? keyText(q) : '');
  const choice = kind === 'single' || kind === 'multiple',
    mixed = selected.some((r) => r.exam_type_id !== selected[0]?.exam_type_id),
    inactive = selected.some((r) => r.exam_type.status !== 'active');
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget),
      get = (k: string) => String(f.get(k) || '').trim();
    fail('');
    wait(true);
    try {
      if (tab === 'draft') {
        if (!get('title')) throw Error('Hãy nhập tên đề.');
        const created = await request<{ id: string }>({
          action: 'draft',
          body: {
            title: get('title'),
            minutes: Number(get('minutes')),
            items: selected.map(({ id, revision }) => ({ id, revision })),
          },
        });
        location.assign('/admin/tests/' + created.id);
        return;
      }
      const answers = choice
        ? options
            .trim()
            .split(/\r?\n/)
            .map((s) => s.trim())
        : kind === 'fill_blank'
          ? answer.split('|').map((s) => s.trim())
          : [];
      if (!exams[exam]) throw Error('Hãy chọn kỳ thi đang hoạt động.');
      if (!get('text')) throw Error('Hãy nhập nội dung câu hỏi.');
      if (
        answers.some((a) => !a) ||
        new Set(answers).size !== answers.length ||
        (choice && (answers.length < 2 || answers.length > 26))
      )
        throw Error(
          'Các phương án cần khác nhau và không để trống. Trắc nghiệm cần 2–26 lựa chọn.',
        );
      const ids = answer
        .toUpperCase()
        .split(',')
        .map((t) =>
          /^[A-Z]$/.test(t.trim()) ? t.trim().charCodeAt(0) - 65 : -1,
        );
      if (
        choice &&
        (ids.some((i) => i < 0 || i >= answers.length) ||
          new Set(ids).size !== ids.length ||
          (kind === 'single' ? ids.length !== 1 : ids.length < 2))
      )
        throw Error('Kiểm tra chữ cái của đáp án đúng.');
      const question = {
        text: get('text'),
        answers,
        kind,
        correct: choice ? (kind === 'single' ? ids[0] : ids) : null,
        points: Number(get('points')),
        image: null,
        why: get('why'),
      };
      const result = await request<Row>({
        action: row ? 'edit' : 'create',
        id: row?.id,
        body: {
          examTypeId: exam,
          skill,
          difficulty: level,
          question,
          revision: row?.revision,
        },
      });
      saved(result);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const cancel = (
    <button className="btn white" type="button" disabled={busy} onClick={close}>
      {tab === 'draft' ? 'Chọn thêm' : 'Hủy'}
    </button>
  );
  return (
    <dialog
      id="bankModal"
      ref={dialog}
      aria-labelledby="head51"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="head51">
        <h2 id="head51">
          {
            {
              add: 'Thêm câu hỏi',
              edit: 'Chỉnh sửa câu hỏi',
              detail: 'Chi tiết câu hỏi',
              draft: 'Tạo đề thi · ' + selected.length + ' câu',
            }[tab]
          }{' '}
          {row && '· ' + code(row.id)}
        </h2>
        <button
          className="round51"
          aria-label="Đóng"
          disabled={busy}
          onClick={close}
        >
          <Icon n="close" />
        </button>
      </div>
      {tab === 'detail' && row && q ? (
        <>
          <div className="item51">
            <div className="flow51">
              <b>
                {row.exam_type.code} · {skills[skill]} · {q.points} điểm
              </b>
              <Badge value={level} />
            </div>
            <p>
              <b>{q.text}</b>
            </p>
            {choice &&
              q.answers.map((a, i) => (
                <div
                  key={i}
                  className={
                    'item51 ' +
                    ((
                      Array.isArray(q.correct)
                        ? q.correct.includes(i)
                        : q.correct === i
                    )
                      ? 'ok51'
                      : '')
                  }
                >
                  {letter(i)}. {a}
                </div>
              ))}
            <strong>
              {kind === 'essay' ? 'Chấm thủ công' : 'Đáp án: ' + keyText(q)}
            </strong>
            <p>{q.why}</p>
          </div>
          <div className="actions51">
            <button className="btn white" onClick={() => show('edit')}>
              Chỉnh sửa
            </button>
            <button
              className="btn solid"
              onClick={() => {
                toggle(row);
                close();
              }}
            >
              {selected.some((r) => r.id === row.id)
                ? 'Bỏ chọn'
                : 'Chọn vào đề'}
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={submit}>
          <fieldset disabled={busy}>
            {tab === 'draft' ? (
              <>
                <div className="flow51">
                  <label className="field51">
                    Tên đề thi
                    <input
                      name="title"
                      required
                      maxLength={200}
                      placeholder="Ví dụ: TOEIC Mini Test 01"
                    />
                  </label>
                  <label className="field51">
                    Thời gian (phút)
                    <input
                      type="number"
                      name="minutes"
                      min={1}
                      max={1440}
                      required
                      defaultValue={45}
                    />
                  </label>
                </div>
                <p>
                  Đề nháp dùng bản sao độc lập. Các câu liền nhau cùng kỹ năng
                  và cách chấm được xếp vào một Part.
                </p>
                {!selected.length && (
                  <p>
                    Hãy đánh dấu các câu hỏi trong danh sách trước khi tạo đề.
                  </p>
                )}
                {selected.map((r, i) => (
                  <div key={r.id} className="item51 flow51">
                    <b>
                      {i + 1}. {r.content.text}
                      <small className="sub51">
                        {r.exam_type.code} · {skills[r.skill]} ·{' '}
                        {levels[r.difficulty]}
                      </small>
                    </b>
                    {[-1, 1].map(
                      (n) =>
                        i + n >= 0 &&
                        i + n < selected.length && (
                          <button
                            key={n}
                            type="button"
                            title={n < 0 ? 'Lên' : 'Xuống'}
                            className="round51"
                            onClick={() => {
                              const a = [...selected];
                              a.splice(i + n, 0, ...a.splice(i, 1));
                              reorder(a);
                            }}
                          >
                            <Icon n="down" />
                          </button>
                        ),
                    )}
                    <button
                      className="round51"
                      type="button"
                      title="Bỏ câu"
                      onClick={() => toggle(r)}
                    >
                      <Icon n="close" />
                    </button>
                  </div>
                ))}
                {(mixed || inactive || selected.length > 500) && (
                  <p role="alert">
                    Chọn tối đa 500 câu thuộc cùng một kỳ thi đang hoạt động.
                  </p>
                )}
              </>
            ) : (
              <>
                <div className="options51">
                  {[
                    {
                      label: 'Kỳ thi',
                      value: exam,
                      options: exams,
                      change: category,
                      icon: 'cap',
                    },
                    {
                      label: 'Kỹ năng',
                      value: skill,
                      options: skills,
                      change: setSkill,
                      icon: 'book',
                    },
                    {
                      label: 'Độ khó',
                      value: level,
                      options: levels,
                      change: setLevel,
                      icon: 'rise',
                    },
                    {
                      label: 'Dạng câu',
                      value: kind,
                      options: kinds,
                      change: (s: string) => {
                        if (s !== kind) {
                          setKind(s);
                          setAnswer('');
                        }
                      },
                      icon: 'filter',
                    },
                  ].map((x, n) => (
                    <div className="field51" key={x.label}>
                      {x.label}
                      <Dropdown
                        {...x}
                        icon={x.icon as 'cap' | 'book' | 'rise' | 'filter'}
                        level={n === 2}
                      />
                    </div>
                  ))}
                </div>
                <label className="field51">
                  Nội dung câu hỏi
                  <textarea
                    name="text"
                    required
                    defaultValue={q?.text}
                    rows={3}
                  />
                </label>
                {choice && (
                  <label className="field51">
                    Lựa chọn · mỗi dòng một đáp án, từ A đến Z
                    <textarea
                      required
                      value={options}
                      onChange={(e) => setOptions(e.target.value)}
                      rows={4}
                    />
                  </label>
                )}
                <div className="flow51">
                  {kind !== 'essay' && (
                    <label className="field51" style={{ flex: 3 }}>
                      {choice
                        ? kind === 'single'
                          ? 'Đáp án đúng · Ví dụ B'
                          : 'Đáp án đúng · Ví dụ A,C'
                        : 'Đáp án chấp nhận · Phân cách bằng |'}
                      <input
                        required
                        value={answer}
                        onChange={(e) => setAnswer(e.target.value)}
                      />
                    </label>
                  )}
                  <label className="field51">
                    Điểm
                    <input
                      name="points"
                      type="number"
                      min="0.01"
                      step="0.01"
                      max="999999.99"
                      required
                      defaultValue={q?.points ?? 1}
                    />
                  </label>
                </div>
                {kind !== 'essay' && (
                  <label className="field51">
                    Giải thích
                    <textarea name="why" defaultValue={q?.why} />
                  </label>
                )}
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <div className="actions51">
              {cancel}
              <button
                className="btn solid"
                disabled={
                  tab === 'draft' &&
                  (mixed ||
                    inactive ||
                    !selected.length ||
                    selected.length > 500)
                }
              >
                {busy
                  ? 'Đang lưu…'
                  : tab === 'draft'
                    ? 'Tạo đề nháp'
                    : 'Lưu câu hỏi'}
              </button>
            </div>
          </fieldset>
        </form>
      )}
    </dialog>
  );
}
