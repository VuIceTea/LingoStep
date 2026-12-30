import { useState, useRef, useEffect } from 'react';
import { Icon } from '../icons';
import { list, type Course } from '../courses/client';
import { send, type Data } from '../courses/[id]/lessons/client';
import { artClass, Artwork } from './art';
import {
  names,
  kinds,
  used,
  type Asset,
  title,
  href,
  size,
  date,
  symbols,
  call,
  uploadType,
} from './client';
const headings = {
  detail: 'Chi tiết',
  more: 'Thao tác',
  upload: 'Tải tệp lên',
  reuse: 'Gắn vào bài học',
  remove: 'Xóa tệp',
  storage: 'Dung lượng theo loại tệp',
};
export type Mode = keyof typeof headings;
type Ref = {
  id: string;
  title: string;
  course_id: string;
  course: { title: string };
};
export default function MediaModal({
  files,
  mode,
  close,
  done,
}: {
  files: Asset[];
  mode: Mode;
  close: () => void;
  done: (s: string) => void;
}) {
  const a = files[0],
    dialog = useRef<HTMLDialogElement>(null),
    picker = useRef<HTMLInputElement>(null);
  const [tab, open] = useState(mode),
    [error, fail] = useState(''),
    [busy, wait] = useState(''),
    [queue, set] = useState<File[]>([]),
    [refs, links] = useState<Ref[]>([]),
    [courses, options] = useState<Course[]>([]),
    [course, choose] = useState(''),
    [lessons, rows] = useState<Data['lessions']>([]),
    [id, pick] = useState(''),
    [loading, load] = useState(false),
    [changed, mark] = useState(false),
    [confirm, accept] = useState(false);
  const current = lessons.find((l) => l.id === id),
    main = files.filter((f) => f.kind !== 'document'),
    replacing = !!(
      main.length &&
      current?.media_id &&
      main[0].id !== current.media_id
    );
  const problem = files.some(
    (f) => f.usage.attemptAnswers || f.status !== 'ready',
  )
    ? 'Tệp chưa sẵn sàng hoặc thuộc bài làm của học viên.'
    : main.length > 1
      ? 'Mỗi bài chỉ có một video, hình ảnh hoặc âm thanh chính. Hãy chọn lại.'
      : files.length - main.length > 20
        ? 'Tối đa 20 tài liệu mỗi bài.'
        : '';
  function dismiss() {
    if (!busy) {
      if (changed) done('Đã cập nhật thư viện.');
      else close();
    }
  }
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  useEffect(() => {
    const ac = new AbortController();
    if (tab === 'detail')
      call<Ref[]>('references', a.id, undefined, ac.signal)
        .then(links)
        .catch((e) => {
          if (!ac.signal.aborted) fail(e.message);
        });
    if (tab === 'reuse' && !problem) {
      load(true);
      list(ac.signal)
        .then(options)
        .catch((e) => {
          if (!ac.signal.aborted) fail(e.message);
        })
        .finally(() => {
          if (!ac.signal.aborted) load(false);
        });
    }
    return () => ac.abort();
  }, [tab, a, problem]);
  useEffect(() => {
    if (!course) return;
    let live = true;
    send<Data>(course, 'list')
      .then((r) => {
        if (live) rows(r.lessions);
      })
      .catch((e) => {
        if (live) fail(e.message);
      })
      .finally(() => {
        if (live) load(false);
      });
    return () => {
      live = false;
    };
  }, [course]);
  function add(items: FileList) {
    if (busy) return;
    const next = queue.slice();
    fail('');
    for (const f of Array.from(items)) {
      try {
        uploadType(f);
        next.push(f);
      } catch (e) {
        fail(f.name + ' · ' + (e as Error).message);
      }
    }
    set(next);
  }
  async function run() {
    fail('');
    try {
      if (tab === 'upload') {
        for (const [i, f] of queue.entries()) {
          wait('Đang tải ' + (i + 1) + '/' + queue.length + '…');
          const form = new FormData();
          form.set('file', f, encodeURIComponent(f.name));
          await call(uploadType(f), '', form);
          mark(true);
          set((q) => q.slice(1));
        }
        done('Đã tải tệp lên thư viện.');
      } else if (tab === 'remove') {
        wait('Đang xóa…');
        let n = 0;
        for (const f of files) {
          try {
            await call('remove', f.id);
            n++;
          } catch (e) {
            if (n) {
              done(
                'Đã xóa ' +
                  n +
                  '/' +
                  files.length +
                  ' tệp. Kiểm tra các tệp còn lại.',
              );
              return;
            }
            throw e;
          }
        }
        done('Đã xóa ' + n + ' tệp.');
      } else if (current) {
        wait('Đang lưu…');
        await call('reuse', '', {
          courseId: course,
          lessonId: id,
          previous: current.media_id,
          ids: files.map((f) => f.id),
        });
        done('Đã gắn học liệu vào bài học.');
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait('');
    }
  }
  const submit = (s: string, disabled = false) => (
    <div className="mediaBtns">
      <button className="btn white" disabled={!!busy} onClick={dismiss}>
        Hủy
      </button>
      <button
        className={'btn ' + (tab === 'remove' ? 'remove45' : 'solid')}
        disabled={!!busy || disabled}
        onClick={run}
      >
        {busy || s}
      </button>
    </div>
  );
  const download = () => (
    <a
      className={tab === 'more' ? 'entry' : 'btn white'}
      href={href(a.id)}
      download={title(a)}
    >
      <Icon n="download" />
      Tải xuống
    </a>
  );
  return (
    <dialog
      id="dialog"
      ref={dialog}
      aria-labelledby="mediaTitle"
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
    >
      <div className="row14">
        <h2 id="mediaTitle">
          {tab === 'detail' || tab === 'more' ? title(a) : headings[tab]}
        </h2>
        <button disabled={!!busy} aria-label="Đóng" onClick={dismiss}>
          <Icon n="close" />
        </button>
      </div>
      {tab === 'storage' &&
        kinds.map((k) => (
          <div className="fileline" key={k}>
            <Icon n={symbols[k]} />
            <strong>{names[k]}</strong>
            {size(
              files
                .filter((f) => f.kind === k)
                .reduce((s, f) => s + f.size_bytes, 0),
            )}
          </div>
        ))}
      {tab === 'detail' && (
        <>
          <div className={artClass(a)}>
            <Artwork a={a} full />
          </div>
          <div className="fileline">
            <strong>
              {names[a.kind]} · {size(a.size_bytes)}
            </strong>
            {date(a)}
          </div>
          <h3>Nơi sử dụng ({used(a)})</h3>
          {refs.map((r) => (
            <a
              className="entry"
              key={r.id}
              href={'/admin/courses/' + r.course_id + '/lessons'}
            >
              <Icon n="book" />
              {r.course.title} · {r.title}
            </a>
          ))}
          {!used(a) && <p>Tệp chưa được sử dụng.</p>}
          {!!a.usage.questions && <p>{a.usage.questions} câu hỏi</p>}
          {!!a.usage.questionGroups && (
            <p>{a.usage.questionGroups} nhóm câu hỏi</p>
          )}
          {!!a.usage.attemptAnswers && (
            <p>{a.usage.attemptAnswers} câu trả lời</p>
          )}
          <div className="mediaBtns">
            {!used(a) && (
              <button className="btn remove45" onClick={() => open('remove')}>
                Xóa
              </button>
            )}
            {download()}
            <button className="btn solid" onClick={() => open('reuse')}>
              Gắn vào bài học
            </button>
          </div>
        </>
      )}
      {tab === 'more' && (
        <>
          <button className="entry" onClick={() => open('detail')}>
            <Icon n="eye" />
            Xem chi tiết
          </button>
          {download()}
          <button className="entry" onClick={() => open('reuse')}>
            <Icon n="book" />
            Gắn vào bài học
          </button>
          <button className="entry warn45" onClick={() => open('remove')}>
            <Icon n="del" />
            Xóa tệp
          </button>
        </>
      )}
      {tab === 'remove' &&
        (files.some(used) ? (
          <p>
            Chỉ có thể xóa tệp chưa sử dụng. Hãy bỏ chọn những tệp đã được gắn.
          </p>
        ) : (
          <>
            <p>
              Xóa vĩnh viễn {files.length} tệp khỏi kho media? Thao tác này
              không thể hoàn tác.
            </p>
            {files.map((f) => (
              <div className="fileline" key={f.id}>
                {title(f)}
              </div>
            ))}
            {submit('Xóa tệp')}
          </>
        ))}
      {tab === 'reuse' &&
        (problem ? (
          <p>{problem}</p>
        ) : (
          <>
            <p>
              Chọn nơi sử dụng {files.length} tệp. Tệp gốc được giữ trong thư
              viện.
            </p>
            <label>
              Khóa học
              <select
                value={course}
                disabled={!!busy}
                onChange={(e) => {
                  choose(e.target.value);
                  load(!!e.target.value);
                  rows([]);
                  pick('');
                  fail('');
                  accept(false);
                }}
              >
                <option value="">Chọn khóa học</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Bài học
              <select
                value={id}
                disabled={!!busy || !lessons.length}
                onChange={(e) => {
                  pick(e.target.value);
                  accept(false);
                }}
              >
                <option value="">
                  {loading
                    ? 'Đang tải…'
                    : course && !lessons.length
                      ? 'Khóa học chưa có bài học'
                      : 'Chọn bài học'}
                </option>
                {lessons.map((l) => (
                  <option value={l.id} key={l.id}>
                    {l.position}. {l.title}
                  </option>
                ))}
              </select>
            </label>
            {replacing && (
              <label>
                <input
                  type="checkbox"
                  checked={confirm}
                  onChange={(e) => accept(e.target.checked)}
                />{' '}
                Thay media chính hiện tại của bài học này
              </label>
            )}
            {submit('Gắn vào bài học', !current || (replacing && !confirm))}
          </>
        ))}
      {tab === 'upload' && (
        <>
          <input
            hidden
            type="file"
            ref={picker}
            multiple
            accept=".mp4,.jpg,.jpeg,.png,.webp,.mp3,.wav,.pdf,.docx,.pptx,.xlsx"
            onChange={(e) => {
              if (e.target.files) add(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            disabled={!!busy}
            className="uploadbox"
            onClick={() => picker.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              add(e.dataTransfer.files);
            }}
          >
            <Icon n="upload" />
            <b>Kéo thả tệp vào đây hoặc chọn từ máy</b>
            <small>
              MP4 H.264 · 500 MB | JPG, PNG, WebP · 5 MB
              <br />
              MP3, WAV · 50 MB | PDF, DOCX, PPTX, XLSX · 10 MB
            </small>
          </button>
          {queue.map((f, i) => (
            <div className="fileline" key={i}>
              <strong>{f.name}</strong>
              {size(f.size)}
              <button
                aria-label="Gỡ tệp"
                disabled={!!busy}
                onClick={() => set(queue.filter((_, j) => i !== j))}
              >
                <Icon n="close" />
              </button>
            </div>
          ))}
          {submit('Thêm vào thư viện', !queue.length)}
        </>
      )}
      {error && (
        <p className="warn45" role="alert">
          {error}
        </p>
      )}
    </dialog>
  );
}
