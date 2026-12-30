import { useState, useEffect, useRef } from 'react';
import { Icon } from '../icons';
import { Dropdown, Badge } from './dropdown';
import { skills, levels, kinds, request, type Row } from './client';
import './tools.css';
const url = '/api/auth/admin-bank/excel';
type Sheet = {
  created: number;
  rows: { line: number; values: string[]; errors: string[] }[];
};
type Sample = { required: number[]; available: number[][]; data: Row[] };
type Props = {
  exams: Record<string, string>;
  params: Record<string, string>;
  count: number;
  done: (n: number) => void;
};
export default function Tools({ exams, params, count, done }: Props) {
  const [mode, show] = useState(''),
    [error, fail] = useState(''),
    [busy, wait] = useState(false);
  async function download(template: boolean) {
    wait(true);
    fail('');
    try {
      const query = new URLSearchParams();
      if (template) query.set('template', '1');
      else
        for (const [k, v] of Object.entries(params))
          if (v.trim()) query.set(k, v.trim());
      const res = await fetch(url + '?' + query);
      if (!res.ok)
        throw Error(
          res.status === 413
            ? 'Hãy lọc xuống tối đa 1.000 câu và kiểm tra độ dài nội dung.'
            : 'Không tải được tệp Excel.',
        );
      const a = document.createElement('a');
      a.href = URL.createObjectURL(await res.blob());
      a.download = template
        ? 'LingoStep-NganHang-Mau.xlsx'
        : 'LingoStep-NganHang.xlsx';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <div className="tools52">
        <button className="btn white" onClick={() => show('Nhập Excel')}>
          <Icon n="upload" />
          Nhập Excel
        </button>
        <button
          className="btn white"
          disabled={busy || !count}
          onClick={() => download(false)}
          title="Xuất tất cả kết quả theo bộ lọc"
        >
          <Icon n="download" />
          Xuất Excel ({count})
        </button>
        <button
          className="btn white"
          disabled={busy}
          onClick={() => download(true)}
        >
          <Icon n="paper" />
          Tải mẫu
        </button>
        <button
          className="btn solid"
          onClick={() => show('Tạo đề ngẫu nhiên')}
          disabled={!Object.keys(exams).length}
        >
          <Icon n="layers" />
          Tạo đề ngẫu nhiên
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {mode && (
        <Panel
          mode={mode}
          close={() => show('')}
          exams={exams}
          defaultExam={params.examTypeId}
          done={(n) => {
            show('');
            done(n);
          }}
        />
      )}
    </>
  );
}
function Panel({
  mode,
  close,
  exams,
  defaultExam,
  done,
}: {
  mode: string;
  close: () => void;
  defaultExam: string;
  exams: Props['exams'];
  done: Props['done'];
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, wait] = useState(false);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      id="bankModal"
      className="panel52"
      ref={ref}
      aria-label={mode}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="head51">
        <h2>{mode}</h2>
        <button
          aria-label="Đóng"
          disabled={busy}
          className="round51"
          onClick={close}
        >
          <Icon n="close" />
        </button>
      </div>
      <fieldset disabled={busy}>
        {mode === 'Nhập Excel' ? (
          <Import done={done} wait={wait} />
        ) : (
          <Random
            exams={exams}
            wait={wait}
            initial={exams[defaultExam] ? defaultExam : Object.keys(exams)[0]}
          />
        )}
      </fieldset>
      {busy && <p role="status">Đang xử lý…</p>}
    </dialog>
  );
}
type Wait = (busy: boolean) => void;
function Import({ done, wait }: { done: Props['done']; wait: Wait }) {
  const [file, setFile] = useState<File>(),
    [result, set] = useState<Sheet>(),
    [err, fail] = useState(''),
    [only, filter] = useState(false),
    [limit, more] = useState(15);
  const errors = result?.rows.filter((r) => r.errors.length) ?? [],
    rows = only ? errors : (result?.rows ?? []);
  async function send(f: File, commit = false) {
    setFile(f);
    fail('');
    filter(false);
    more(15);
    set(undefined);
    if (
      !f.size ||
      f.size > 2097152 ||
      !f.name.toLowerCase().endsWith('.xlsx')
    ) {
      fail('Hãy chọn tệp .xlsx có dữ liệu, tối đa 2 MB.');
      return;
    }
    const body = new FormData();
    body.set('file', f, 'bank.xlsx');
    wait(true);
    try {
      const res = await fetch(
        url + '?action=' + (commit ? 'import' : 'preview'),
        { method: 'POST', body },
      );
      if (!res.ok)
        throw Error(
          res.status === 409
            ? 'Ngân hàng vừa thay đổi. Vui lòng kiểm tra lại tệp.'
            : 'Không thể đọc tệp. Kiểm tra định dạng và kết nối.',
        );
      const value: Sheet = await res.json();
      if (value.created) done(value.created);
      else set(value);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <p>
        Mỗi dòng là một câu hỏi. Dùng trang NganHang trong{' '}
        <a href={url + '?template=1'} download="LingoStep-NganHang-Mau.xlsx">
          file mẫu
        </a>
        . Tối đa 1.000 câu, 2 MB.
      </p>
      <label className="field51">
        {file?.name || 'Chọn tệp Excel'}
        <input
          type="file"
          accept=".xlsx"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void send(f);
          }}
        />
      </label>
      {err && <p role="alert">{err}</p>}
      {result && (
        <>
          <div className="head51">
            <strong>{result.rows.length - errors.length} dòng hợp lệ</strong>
            {!!errors.length && (
              <button className="btn white" onClick={() => filter(!only)}>
                {only ? 'Xem tất cả' : 'Lọc ' + errors.length + ' dòng lỗi'}
              </button>
            )}
          </div>
          {errors.length > 0 && (
            <p role="alert">
              Chưa nhập dữ liệu. Sửa dòng lỗi hoặc trùng rồi chọn lại tệp.
            </p>
          )}
          <div className="list52">
            {rows.slice(0, limit).map(({ line, values: v, errors: issues }) => (
              <details
                key={line}
                className={'item51 ' + (issues.length ? 'invalid52' : '')}
              >
                <summary>
                  {line ? 'Dòng ' + line + ' · ' : ''}
                  {v[4]}
                  {issues.map((x) => (
                    <span key={x}>{x}</span>
                  ))}
                </summary>
                {v.length > 0 && (
                  <>
                    <p>
                      {v[0]} · {skills[v[1]] || v[1]} · {levels[v[2]] || v[2]} ·{' '}
                      {kinds[v[3]] || v[3]} · {v[6]} điểm
                    </p>
                    {v.slice(8).map(
                      (a, i) =>
                        a && (
                          <div key={i}>
                            {String.fromCharCode(65 + i)}. {a}
                          </div>
                        ),
                    )}
                    <b>
                      {v[3] === 'essay' ? 'Chấm thủ công' : 'Đáp án: ' + v[5]}
                    </b>
                    <p>{v[7]}</p>
                  </>
                )}
              </details>
            ))}
            {rows.length > limit && (
              <button className="btn white" onClick={() => more(limit + 30)}>
                Xem thêm
              </button>
            )}
          </div>
          <div className="actions51">
            <button
              className="btn solid"
              disabled={!!errors.length || !rows.length}
              onClick={() => file && send(file, true)}
            >
              Xác nhận nhập
            </button>
          </div>
        </>
      )}
    </>
  );
}
type Preset = {
  id: string;
  name: string;
  config: {
    sample: {
      examTypeId: string;
      count: number;
      skills: { skill: string; count: number }[];
      ratios: Record<string, number>;
    };
    minutes: number;
    copies: number;
    shuffleQuestions: boolean;
    shuffleAnswers: boolean;
  };
};
type Draft = { id: string; title: string };
function Random({
  exams,
  initial,
  wait,
}: {
  exams: Props['exams'];
  initial: string;
  wait: Wait;
}) {
  const [exam, change] = useState(initial),
    [count, total] = useState(10),
    [mix, adjust] = useState<Record<string, number>>({ reading: 10 }),
    [ratios, ratio] = useState<Record<string, number>>({
      easy: 30,
      medium: 50,
      hard: 20,
    }),
    [err, fail] = useState(''),
    [result, set] = useState<Sample>(),
    [title, name] = useState(''),
    [minutes, duration] = useState(45);
  const [list, update] = useState<Preset[]>([]),
    [key, rename] = useState(''),
    [copies, setCopies] = useState(1),
    [shuffleQuestions, questions] = useState(true),
    [shuffleAnswers, answers] = useState(true),
    [created, show] = useState<Draft[]>([]),
    [notice, info] = useState('');
  useEffect(() => {
    const ac = new AbortController();
    request<Preset[]>(undefined, '?presets=1', ac.signal)
      .then((rows) => update((old) => (old.length ? old : rows)))
      .catch(() => {
        if (!ac.signal.aborted) fail('Không tải được cấu hình.');
      });
    return () => ac.abort();
  }, []);
  const selected = Object.entries(mix)
    .filter(([, n]) => n > 0)
    .map(([skill, count]) => ({ skill, count }));
  const sum = (a: Record<string, number>) =>
    Object.values(a).reduce((x, y) => x + y, 0);
  const valid =
    !!exams[exam] &&
    Number.isInteger(minutes) &&
    minutes >= 1 &&
    minutes <= 1440 &&
    Number.isInteger(copies) &&
    copies >= 1 &&
    copies <= 10 &&
    copies * count <= 1000 &&
    (copies === 1 || shuffleQuestions || shuffleAnswers) &&
    count >= 1 &&
    count <= 500 &&
    sum(mix) === count &&
    sum(ratios) === 100 &&
    [...Object.values(mix), ...Object.values(ratios)].every(
      (n) => Number.isInteger(n) && n >= 0,
    );
  async function save() {
    wait(true);
    fail('');
    info('');
    try {
      const row = await request<Preset>({
        action: 'presets',
        body: {
          name: key.trim(),
          config: {
            minutes,
            copies,
            shuffleQuestions,
            shuffleAnswers,
            sample: { examTypeId: exam, count, skills: selected, ratios },
          },
        },
      });
      update((old) => [row, ...old.filter((x) => x.id !== row.id)]);
      info('Đã lưu cấu hình ' + row.name);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function load(id: string) {
    const row = list.find((x) => x.id === id);
    if (!row) return;
    const c = row.config;
    clear();
    info('');
    rename(row.name);
    change(c.sample.examTypeId);
    total(c.sample.count);
    adjust(Object.fromEntries(c.sample.skills.map((x) => [x.skill, x.count])));
    ratio(c.sample.ratios);
    duration(c.minutes);
    setCopies(c.copies ?? 1);
    questions(!!c.shuffleQuestions);
    answers(!!c.shuffleAnswers);
  }
  function clear() {
    set(undefined);
    fail('');
  }
  function distribute(n: number, keys = Object.keys(mix)) {
    if (!keys.length) return;
    adjust(
      Object.fromEntries(
        keys.map((key, i) => [
          key,
          Math.floor(n / keys.length) + (i < n % keys.length ? 1 : 0),
        ]),
      ),
    );
  }
  async function sample() {
    clear();
    wait(true);
    try {
      set(
        await request<Sample>({
          action: 'sample',
          body: { examTypeId: exam, count, skills: selected, ratios },
        }),
      );
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function create() {
    if (!result?.data.length) return;
    fail('');
    wait(true);
    try {
      const test = await request<{ id: string; tests?: Draft[] }>({
        action: 'draft',
        body: {
          title: title.trim(),
          copies,
          shuffleQuestions,
          shuffleAnswers,
          minutes,
          items: result.data.map(({ id, revision }) => ({ id, revision })),
        },
      });
      if (test.tests) {
        show(test.tests);
        wait(false);
        return;
      }
      location.assign('/admin/tests/' + test.id);
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  if (created.length)
    return (
      <>
        <h3>Đã tạo {created.length} mã đề nháp</h3>
        {created.map((d) => (
          <a key={d.id} className="item51" href={'/admin/tests/' + d.id}>
            {d.title} →
          </a>
        ))}
      </>
    );
  return (
    <>
      {list.length > 0 && (
        <Dropdown
          icon="book"
          label="Cấu hình đã lưu"
          options={Object.fromEntries(list.map((x) => [x.id, x.name]))}
          value=""
          placeholder="Áp dụng cấu hình đã lưu"
          change={load}
        />
      )}
      <div className="options51">
        <div className="field51">
          Kỳ thi
          <Dropdown
            label="Kỳ thi"
            options={exams}
            value={exam}
            change={(x) => {
              change(x);
              clear();
            }}
            icon="cap"
          />
        </div>
        <label className="field51">
          Tổng số câu (1–500)
          <input
            type="number"
            min={1}
            max={500}
            value={count || ''}
            onChange={(e) => {
              const n = Number(e.target.value);
              total(n);
              distribute(n);
              clear();
            }}
          />
        </label>
      </div>
      <div className="head51">
        <b>
          Kỹ năng · {sum(mix)}/{count} câu
        </b>
        <button
          className="btn white"
          onClick={() => {
            distribute(count);
            clear();
          }}
        >
          Chia đều
        </button>
      </div>
      <div className="matrix52">
        {Object.entries(skills).map(([key, label]) => (
          <div key={key} className={'skill52 ' + (key in mix ? 'yes52' : '')}>
            <label>
              <input
                type="checkbox"
                checked={key in mix}
                onChange={(e) => {
                  const next = { ...mix };
                  if (e.target.checked) next[key] = 0;
                  else delete next[key];
                  if (!Object.keys(next).length) adjust({});
                  else distribute(count, Object.keys(next));
                  clear();
                }}
              />
              {label}
            </label>
            {key in mix && (
              <input
                aria-label={'Số câu ' + label}
                type="number"
                min={1}
                max={500}
                value={mix[key] || ''}
                onChange={(e) => {
                  adjust({ ...mix, [key]: Number(e.target.value) });
                  clear();
                }}
              />
            )}
          </div>
        ))}
      </div>
      <b>Tỷ lệ độ khó · {sum(ratios)}%</b>
      <div className="matrix52">
        {Object.keys(levels).map((key) => (
          <label key={key} className="field51">
            <Badge value={key} />
            <input
              type="number"
              aria-label={levels[key] + ' (%)'}
              min={0}
              max={100}
              value={ratios[key] || ''}
              placeholder="0"
              onChange={(e) => {
                ratio({ ...ratios, [key]: Number(e.target.value) });
                clear();
              }}
            />
          </label>
        ))}
      </div>
      <div className="options51">
        {' '}
        <label className="field51">
          Thời gian (phút)
          <input
            type="number"
            min={1}
            max={1440}
            value={minutes || ''}
            onChange={(e) => duration(Number(e.target.value))}
          />
        </label>
        <label className="field51">
          Số mã đề (1–10)
          <input
            type="number"
            min={1}
            max={10}
            value={copies || ''}
            onChange={(e) => setCopies(Number(e.target.value))}
          />
        </label>
      </div>
      <div className="options51">
        <label className="skill52">
          <input
            type="checkbox"
            checked={shuffleQuestions}
            onChange={(e) => questions(e.target.checked)}
          />{' '}
          Đảo câu trong Part
        </label>
        <label className="skill52">
          <input
            type="checkbox"
            checked={shuffleAnswers}
            onChange={(e) => answers(e.target.checked)}
          />{' '}
          Đảo đáp án trắc nghiệm
        </label>
      </div>
      <p>
        Các mã dùng chung bộ câu hỏi. Tối đa 1.000 câu cho cả đợt. Khi tạo nhiều
        mã, hãy chọn ít nhất một cách đảo.
      </p>
      <div className="head51">
        <label className="field51">
          Tên cấu hình
          <input
            placeholder="Ví dụ: TOEIC 45 phút"
            maxLength={80}
            value={key}
            onChange={(e) => {
              rename(e.target.value);
              info('');
            }}
          />
        </label>
        <button
          className="btn white"
          disabled={!key.trim() || !valid || Object.values(mix).includes(0)}
          onClick={save}
        >
          {list.some((x) => x.name === key.trim())
            ? 'Cập nhật cấu hình'
            : 'Lưu cấu hình'}
        </button>
      </div>
      {notice && <p role="status">{notice}</p>}
      {!valid || Object.values(mix).includes(0) ? (
        <p role="alert">
          Nhập 1–500 câu, mỗi kỹ năng đã chọn ít nhất một câu, tổng số câu phải
          khớp và tỷ lệ phải bằng 100%.
        </p>
      ) : (
        <p>Số câu được làm tròn theo phần dư lớn nhất để giữ đúng tổng.</p>
      )}
      <button
        className="btn solid"
        disabled={!valid || Object.values(mix).includes(0)}
        onClick={sample}
      >
        <Icon n="reset" />
        {result ? 'Chọn lại ngẫu nhiên' : 'Chọn câu và xem trước'}
      </button>
      {result && (
        <>
          <div className="item51">
            <b>Số câu có sẵn theo kỹ năng</b>
            <div className="stock52">
              <span>Kỹ năng</span>
              {Object.values(levels).map((k) => (
                <b key={k}>{k}</b>
              ))}
            </div>
            {selected.map((s, i) => (
              <div className="stock52" key={s.skill}>
                <span>
                  {skills[s.skill]} ({s.count})
                </span>
                {result.available[i].map((n, j) => (
                  <span key={j}>{n}</span>
                ))}
              </div>
            ))}
            <div className="stock52">
              <strong>Cần lấy</strong>
              {result.required.map((n, i) => (
                <strong key={i}>{n}</strong>
              ))}
            </div>
          </div>
          {!result.data.length ? (
            <p role="alert">
              Không đủ câu để đáp ứng đồng thời số lượng từng kỹ năng và tỷ lệ
              độ khó. Hãy đổi phân bổ hoặc thêm câu hỏi.
            </p>
          ) : (
            <>
              <b>Đã chọn {result.data.length} câu không lặp</b>
              <div className="list52">
                {result.data.map((r, i) => (
                  <div className="item51" key={r.id}>
                    <b>
                      {i + 1}. {r.content.text}
                    </b>
                    <small className="sub51">
                      {skills[r.skill]} · {levels[r.difficulty]} ·{' '}
                      {kinds[r.content.kind]}
                    </small>
                  </div>
                ))}
              </div>
              <label className="field51">
                Tên đề thi
                <input
                  maxLength={copies > 1 ? 190 : 200}
                  placeholder="Ví dụ: TOEIC Mini Test 01"
                  value={title}
                  onChange={(e) => name(e.target.value)}
                />
              </label>
              <div className="actions51">
                <button
                  className="btn solid"
                  disabled={
                    !valid ||
                    !title.trim() ||
                    (copies > 1 && title.trim().length > 190) ||
                    minutes < 1 ||
                    minutes > 1440 ||
                    !Number.isInteger(minutes)
                  }
                  onClick={create}
                >
                  {copies === 1
                    ? 'Tạo đề nháp'
                    : 'Tạo ' + copies + ' mã đề nháp'}
                </button>
              </div>
            </>
          )}
        </>
      )}
      {err && <p role="alert">{err}</p>}
    </>
  );
}
