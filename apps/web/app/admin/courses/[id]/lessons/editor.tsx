import { useState, useRef, type FormEvent } from 'react';
import { Icon } from '../../../icons';
import { send, num, size, duration, type Lesson } from './client';
export default function Editor({
  course,
  l,
  count,
  close,
  saved,
  lock,
}: {
  course: string;
  l?: Lesson;
  count: number;
  close: () => void;
  saved: (id: string) => void;
  lock: (b: boolean) => void;
}) {
  const [video, setVideo] = useState<File>(),
    [keep, setKeep] = useState(!!l?.media_id),
    [files, setFiles] = useState<File[]>([]),
    [removed, remove] = useState<string[]>([]),
    [error, fail] = useState(''),
    [busy, wait] = useState('');
  const uploaded = useRef<string | null>(null);
  const docs = l?.documents.filter((d) => !removed.includes(d.id)) || [];
  function attach(k: number, list: FileList) {
    const items = Array.from(list);
    if (!items.length || busy) return;
    fail('');
    if (!k) {
      if (
        items.length !== 1 ||
        !items[0].name.toLowerCase().endsWith('.mp4') ||
        items[0].size > 500 * 1048576
      )
        return fail('Chọn một video MP4 tối đa 500 MB.');
      setVideo(items[0]);
      uploaded.current = null;
      return;
    }
    if (
      files.length + items.length > 5 ||
      docs.length + files.length + items.length > 20
    )
      return fail('Tối đa 5 tệp mới mỗi lần lưu và 20 tài liệu mỗi bài.');
    if (
      items.some(
        (f) =>
          !f.size ||
          f.size > 10 * 1048576 ||
          !/[.](pdf|docx|pptx|xlsx)$/i.test(f.name),
      )
    )
      return fail('Chọn PDF, DOCX, PPTX hoặc XLSX tối đa 10 MB mỗi tệp.');
    setFiles([...files, ...items]);
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    if (
      !String(form.get('title')).trim() ||
      !String(form.get('content')).trim()
    )
      return fail('Vui lòng nhập tên và nội dung bài học.');
    lock(true);
    fail('');
    try {
      if (video && !uploaded.current) {
        wait('Đang tải video…');
        const v = new FormData();
        v.append('file', video);
        uploaded.current = (
          await send<{ id: string }>(course, 'video', '', v)
        ).id;
      }
      wait('Đang lưu…');
      const data = new FormData();
      data.set(
        'lesson',
        JSON.stringify({
          id: l?.id,
          updatedAt: l?.updated_at,
          title: form.get('title'),
          contentMd: form.get('content'),
          position: Number(form.get('position')),
          isRequired: form.has('required'),
          remove: removed,
          mediaId: video ? uploaded.current : keep ? l?.media_id : null,
        }),
      );
      files.forEach((f) => data.append('files', f, encodeURIComponent(f.name)));
      const result = await send<{ id: string }>(course, 'save', '', data);
      saved(result.id);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait('');
      lock(false);
    }
  }
  function line(name: string, info: string, fn: () => void, isVideo = false) {
    return (
      <div className="fileline">
        <Icon n={isVideo ? 'video' : 'paper'} />
        <span>
          {name} <small>{info}</small>
        </span>
        <button type="button" aria-label={'Gỡ ' + name} onClick={fn}>
          <Icon n="close" />
        </button>
      </div>
    );
  }
  return (
    <form className="form" onSubmit={submit}>
      <fieldset disabled={!!busy}>
        <label htmlFor="lname">Tên bài học</label>
        <input
          id="lname"
          name="title"
          required
          maxLength={200}
          placeholder="Ví dụ: Mô tả vị trí đồ vật"
          defaultValue={l?.title}
        />
        <label htmlFor="lcontent">Nội dung bài học</label>
        <textarea
          id="lcontent"
          name="content"
          required
          placeholder="Nhập hướng dẫn và nội dung bài học…"
          defaultValue={l?.content_md}
        />
        <div className="dual">
          {['Video bài giảng', 'Tài liệu đính kèm'].map((name, k) => (
            <div key={name}>
              <input
                type="file"
                hidden
                id={'f44' + k}
                multiple={!!k}
                accept={k ? '.pdf,.docx,.pptx,.xlsx' : 'video/mp4'}
                onChange={(e) => {
                  if (e.target.files) attach(k, e.target.files);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                className="pick"
                onClick={() => document.getElementById('f44' + k)?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  attach(k, e.dataTransfer.files);
                }}
              >
                <Icon n={k ? 'paper' : 'video'} />
                {name}
                <small>
                  {k
                    ? 'PDF, DOCX, PPTX, XLSX · 10 MB/tệp'
                    : 'MP4 H.264 · Tối đa 500 MB'}
                </small>
                <b>Chọn tệp hoặc kéo thả</b>
              </button>
            </div>
          ))}
        </div>
        {video
          ? line(
              video.name,
              size(video.size),
              () => {
                setVideo(undefined);
                uploaded.current = null;
              },
              true,
            )
          : keep &&
            l &&
            line('Media hiện tại', duration(l), () => setKeep(false), true)}
        {docs.map((d) => (
          <div key={d.id}>
            {line(d.name, size(d.size), () => remove([...removed, d.id]))}
          </div>
        ))}
        {files.map((f, i) => (
          <div key={i}>
            {line(f.name, size(f.size), () =>
              setFiles(files.filter((_, j) => j !== i)),
            )}
          </div>
        ))}
        <label htmlFor="lpos">Vị trí bài học</label>
        <select
          id="lpos"
          name="position"
          defaultValue={l ? l.position : count + 1}
        >
          {Array.from({ length: count + (l ? 0 : 1) }, (_, i) => (
            <option key={i} value={i + 1}>
              Vị trí {num(i + 1)}
            </option>
          ))}
        </select>
        <label className="required">
          <input
            type="checkbox"
            name="required"
            defaultChecked={l?.is_required ?? true}
          />
          Bài học bắt buộc
        </label>
        {error && (
          <p className="warn" role="alert">
            {error}
          </p>
        )}
        <div className="actions44">
          <button type="button" className="btn white" onClick={close}>
            Hủy
          </button>
          <button className="btn solid">
            {busy || (l ? 'Lưu thay đổi' : 'Thêm bài học')}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
