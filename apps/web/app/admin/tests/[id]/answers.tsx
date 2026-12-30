import { useState } from 'react';
import { Icon } from '../../icons';
import { type Question, question } from './client';
const types = {
  single: 'Một đáp án',
  multiple: 'Nhiều đáp án',
  fill_blank: 'Điền từ',
  essay: 'Tự luận',
};
const normalize = (s: string) =>
  s.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase();
function indexes(q: Question) {
  return Array.isArray(q.correct)
    ? q.correct
    : typeof q.correct === 'number' && q.correct >= 0
      ? [q.correct]
      : [];
}
function toggle(a: number[], i: number) {
  return a.includes(i)
    ? a.filter((x) => x !== i)
    : [...a, i].sort((a, b) => a - b);
}
export function invalid(q: Question) {
  if (!q.text.trim()) return 'Hãy nhập nội dung câu hỏi.';
  if (q.kind === 'essay') return '';
  if (
    q.answers.some((a) => !a.trim()) ||
    new Set(q.answers.map((a) => a.trim())).size !== q.answers.length
  )
    return 'Điền đủ các phương án và loại bỏ đáp án trùng.';
  if (q.kind === 'multiple' && indexes(q).length < 2)
    return 'Chọn ít nhất hai đáp án đúng.';
  if (q.kind === 'single' && !indexes(q).length) return 'Chọn một đáp án đúng.';
  return '';
}
export function Answers({
  q,
  update,
  lock,
}: {
  q: Question;
  update: (v: Partial<Question>) => void;
  lock: boolean;
}) {
  const correct = indexes(q),
    fill = q.kind === 'fill_blank',
    essay = q.kind === 'essay';
  function convert(kind: Question['kind']) {
    if (essay || fill || kind === 'essay' || kind === 'fill_blank') {
      if (
        (q.answers.some((a) => a.trim()) || (kind === 'essay' && q.why)) &&
        !confirm(
          'Đổi dạng sẽ xóa các đáp án hiện tại' +
            (kind === 'essay' ? ' và lời giải' : '') +
            '. Tiếp tục?',
        )
      )
        return;
      update({
        kind,
        answers:
          kind === 'essay'
            ? []
            : kind === 'fill_blank'
              ? ['']
              : question().answers,
        correct: kind === 'single' ? -1 : kind === 'multiple' ? [] : null,
        why: kind === 'essay' ? '' : q.why,
      });
    } else
      update({
        kind,
        correct: kind === 'single' ? (correct[0] ?? -1) : correct,
      });
  }
  function remove(i: number) {
    const ids = correct.filter((n) => n !== i).map((n) => (n > i ? n - 1 : n));
    update({
      answers: q.answers.filter((_, n) => n !== i),
      correct: fill ? null : q.kind === 'single' ? (ids[0] ?? -1) : ids,
    });
  }
  return (
    <>
      <div className="flex48 kind49">
        <label htmlFor="kind49">Dạng câu hỏi</label>
        <select
          id="kind49"
          value={q.kind}
          disabled={lock}
          onChange={(e) => convert(e.target.value as Question['kind'])}
        >
          {Object.entries(types).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </div>
      {essay ? (
        <p>
          Học viên nhập bài viết tự do. Giáo viên chấm tối đa {q.points} điểm.
        </p>
      ) : (
        <>
          <div className="flex48">
            <h3>{fill ? 'Đáp án chấp nhận' : 'Đáp án'}</h3>
            <small>
              {fill
                ? 'Nhập mỗi cách viết vào một ô'
                : q.kind === 'multiple'
                  ? 'Chọn ít nhất hai chữ cái đúng'
                  : 'Chọn một chữ cái đúng'}
            </small>
          </div>
          {q.answers.map((a, c) => (
            <div
              key={c}
              className={'ans48 ' + (correct.includes(c) ? 'good48' : '')}
            >
              {fill ? (
                <b>{c + 1}</b>
              ) : (
                <button
                  className="let48"
                  disabled={lock}
                  aria-pressed={correct.includes(c)}
                  onClick={() =>
                    update({
                      correct: q.kind === 'single' ? c : toggle(correct, c),
                    })
                  }
                >
                  {String.fromCharCode(65 + c)}
                </button>
              )}
              <input
                spellCheck={false}
                aria-label={'Đáp án ' + (c + 1)}
                readOnly={lock}
                value={a}
                placeholder="Nhập đáp án"
                onChange={(e) =>
                  update({
                    answers: q.answers.map((t, i) =>
                      i === c ? e.target.value : t,
                    ),
                  })
                }
              />
              {correct.includes(c) && (
                <>
                  <small>Đáp án đúng</small>
                  <Icon n="check" />
                </>
              )}
              {!lock && q.answers.length > (fill ? 1 : 2) && (
                <button
                  aria-label={'Gỡ đáp án ' + (c + 1)}
                  className="remove49"
                  onClick={() => remove(c)}
                >
                  <Icon n="close" />
                </button>
              )}
            </div>
          ))}
          {!lock && (fill || q.answers.length < 26) && (
            <button
              className="b48 add49"
              onClick={() => update({ answers: [...q.answers, ''] })}
            >
              <Icon n="create" />
              Thêm đáp án
            </button>
          )}
          <label className="caption48" htmlFor="why">
            Giải thích đáp án
          </label>
          <textarea
            id="why"
            rows={2}
            readOnly={lock}
            value={q.why}
            onChange={(e) => update({ why: e.target.value })}
          />
        </>
      )}
    </>
  );
}
export function Preview({ q }: { q: Question }) {
  const [picked, pick] = useState<number[]>([]),
    [text, type] = useState(''),
    [done, finish] = useState(false);
  const right =
    q.kind === 'fill_blank'
      ? !!text.trim() && q.answers.some((a) => normalize(a) === normalize(text))
      : picked.length > 0 &&
        picked.length === indexes(q).length &&
        picked.every((i) => indexes(q).includes(i));
  if (q.kind === 'essay')
    return (
      <>
        <textarea rows={6} placeholder="Nhập bài tự luận…" />
        <p>Bài viết được chấm thủ công.</p>
      </>
    );
  return (
    <>
      {q.kind === 'fill_blank' ? (
        <input
          aria-label="Câu trả lời"
          value={text}
          onChange={(e) => {
            type(e.target.value);
            finish(false);
          }}
        />
      ) : (
        <>
          {q.kind === 'multiple' && <p>Chọn tất cả đáp án đúng.</p>}
          {q.answers.map((a, c) => (
            <button
              key={c}
              aria-pressed={picked.includes(c)}
              className={'ans48 ' + (picked.includes(c) ? 'good48' : '')}
              onClick={() => {
                pick(q.kind === 'single' ? [c] : toggle(picked, c));
                finish(q.kind === 'single');
              }}
            >
              {String.fromCharCode(65 + c)}. {a}
            </button>
          ))}
        </>
      )}
      {q.kind !== 'single' && (
        <button className="btn solid add49" onClick={() => finish(true)}>
          Kiểm tra
        </button>
      )}
      {done && (
        <p>
          {right ? 'Chính xác!' : 'Chưa đúng.'} {q.why}
        </p>
      )}
    </>
  );
}
