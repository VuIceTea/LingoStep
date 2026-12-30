'use client';
import { useState, useRef, useEffect, type FormEvent } from 'react';
import { Icon } from '../icons';
import {
  img,
  levels,
  labels,
  price,
  covers,
  norm,
  request,
  type Course,
  type Exam,
  type State,
} from './client';
const titles = {
  create: 'Tạo khóa học',
  edit: 'Chỉnh sửa khóa học',
  view: 'Chi tiết khóa học',
  state: 'Cập nhật trạng thái',
};
export type Mode = keyof typeof titles;
const transitions: Record<State, State[]> = {
  draft: ['published'],
  published: ['draft', 'archived'],
  archived: ['draft'],
};
export default function CourseModal({
  mode,
  c,
  types,
  close,
  saved,
}: {
  mode: Mode;
  c?: Course;
  types: Exam[];
  close: () => void;
  saved: () => void;
}) {
  const [tab, open] = useState(mode),
    [target, change] = useState<State>(),
    [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [cover, pick] = useState(c ? c.cover : covers[0]),
    [file, select] = useState<File>(),
    [src, preview] = useState('');
  const dialog = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    preview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget);
    fail('');
    wait(true);
    try {
      if (tab === 'state') {
        await request(tab, { status: target }, c?.id);
      } else {
        const title = String(f.get('title')).trim(),
          description = String(f.get('description')).trim();
        if (title.length < 5 || description.length < 10)
          throw Error('Tên cần ít nhất 5 ký tự và mô tả cần ít nhất 10 ký tự.');
        let key = cover;
        if (file) {
          const data = new FormData();
          data.set('file', file);
          key = (await request<{ cover: string }>('upload', data)).cover;
          pick(key);
          select(undefined);
        }
        const slug = norm(title)
          .replace(/[^a-z0-9]+/g, '-')
          .slice(0, 180)
          .replace(/^-|-$/g, '');
        await request(
          tab,
          {
            title,
            description,
            price: f.get('price') ? Number(f.get('price')) : null,
            level: Number(f.get('level')) || null,
            cover: key,
            ...(!c
              ? {
                  slug:
                    (slug || 'khoa-hoc') +
                    '-' +
                    crypto.randomUUID().slice(0, 8),
                  examTypeId: f.get('exam'),
                }
              : {}),
          },
          c?.id,
        );
      }
      saved();
    } catch (err) {
      fail(err instanceof Error ? err.message : 'Không thể lưu.');
    } finally {
      wait(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className={'courseModal ' + tab}
      aria-labelledby="courseHeading"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="row14">
        <h2 id="courseHeading">{titles[tab]}</h2>
        <button aria-label="Đóng" disabled={busy} onClick={close}>
          <Icon n="close" />
        </button>
      </div>
      {tab === 'view' && c ? (
        <>
          <img className="hero143" alt="" src={img(c.cover)} />
          <h3>{c.title}</h3>
          <p>{c.description}</p>
          {[
            ['Mã khóa học', c.id],
            ['Danh mục', c.exam_type.code],
            ['Trình độ', levels[c.level || 0]],
            ['Học phí', price(c.price)],
            ['Bài học', c._count.lessions],
            ['Học viên', c._count.enrollments],
            ['Trạng thái', labels[c.status]],
          ].map(([k, v]) => (
            <div key={k} className="pair">
              <span>{k}</span>
              <b>{v}</b>
            </div>
          ))}
          <div className="courseActions">
            <button className="btn solid" onClick={()=>location.assign('/admin/courses/'+c.id+'/lessons')}><Icon n="book"/>Quản lý nội dung</button>
            <button className="btn white" onClick={() => open('state')}>
              Đổi trạng thái
            </button>
            <button className="btn solid" onClick={() => open('edit')}>
              Chỉnh sửa khóa học
            </button>
          </div>
        </>
      ) : (
        <form className="form" onSubmit={save}>
          <fieldset disabled={busy}>
            {tab === 'state' && c ? (
              <>
                <h3>{c.title}</h3>
                <p>Hiện tại · {labels[c.status]}</p>
                {transitions[c.status].map((s) => (
                  <button
                    type="button"
                    key={s}
                    className="entry"
                    aria-pressed={target === s}
                    disabled={
                      s === 'published' &&
                      (!c._count.lessions ||
                        !types.some((t) => t.id === c.exam_type.id))
                    }
                    onClick={() => change(s)}
                  >
                    <Icon
                      n={
                        s === 'published'
                          ? 'check'
                          : s === 'draft'
                            ? 'edit'
                            : 'archive'
                      }
                    />
                    {
                      {
                        published: 'Xuất bản',
                        draft: 'Chuyển về bản nháp',
                        archived: 'Lưu trữ',
                      }[s]
                    }
                  </button>
                ))}
                {c.status === 'draft' && (
                  <p>
                    Để xuất bản, cần ít nhất một bài học và danh mục đang hoạt
                    động.
                  </p>
                )}
              </>
            ) : (
              <>
                <label>Ảnh bìa</label>
                <div className="upload">
                  <img
                    alt="Ảnh bìa xem trước"
                    src={file && src ? src : img(cover)}
                  />
                  <div>
                    <input
                      hidden
                      ref={input}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        if (
                          !['image/jpeg', 'image/png', 'image/webp'].includes(
                            f.type,
                          ) ||
                          f.size > 5242880
                        )
                          return fail('Chọn JPG, PNG hoặc WebP tối đa 5 MB.');
                        fail('');
                        select(f);
                      }}
                    />
                    <button
                      type="button"
                      className="btn solid"
                      onClick={() => input.current?.click()}
                    >
                      <Icon n="media" />
                      Chọn ảnh từ máy
                    </button>
                    <small>
                      {file?.name ||
                        'JPG, PNG, WebP · Tối đa 5 MB · Gợi ý 16:9'}
                    </small>
                  </div>
                </div>
                <label>Hoặc chọn ảnh có sẵn</label>
                <div className="covers">
                  {covers.map((name, i) => (
                    <button
                      type="button"
                      key={name}
                      aria-label={'Ảnh ' + (i + 1)}
                      aria-pressed={!file && cover === name}
                      onClick={() => {
                        select(undefined);
                        pick(name);
                        fail('');
                      }}
                    >
                      <img src={img(name)} alt="" />
                    </button>
                  ))}
                </div>
                <label>
                  Tên khóa học
                  <input
                    name="title"
                    required
                    minLength={5}
                    maxLength={200}
                    defaultValue={c?.title}
                    placeholder="Ví dụ TOEIC 650+"
                  />
                </label>
                <div className="twins">
                  <label>
                    Danh mục
                    <select
                      name="exam"
                      required
                      disabled={!!c}
                      defaultValue={c?.exam_type.id}
                    >
                      {(c ? [c.exam_type] : types).map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.code}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Trình độ
                    <select name="level" defaultValue={c ? (c.level ?? 0) : 1}>
                      {levels.map((l, i) => (
                        <option key={l} value={i}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {!types.length && !c && (
                  <p role="alert">Cần tạo loại kỳ thi đang hoạt động trước.</p>
                )}
                <label>
                  Học phí (VNĐ) · 0 là miễn phí
                  <input
                    name="price"
                    type="number"
                    min={0}
                    max={2147483647}
                    defaultValue={c ? (c.price ?? '') : 0}
                  />
                </label>
                <label>
                  Mô tả
                  <textarea
                    name="description"
                    required
                    minLength={10}
                    maxLength={5000}
                    defaultValue={c?.description}
                  />
                </label>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <div className="courseActions">
              <button type="button" className="btn white" onClick={close}>
                Hủy
              </button>
              <button
                className="btn solid"
                disabled={tab === 'state' ? !target : !c && !types.length}
              >
                {busy
                  ? 'Đang lưu…'
                  : tab === 'state'
                    ? 'Xác nhận'
                    : c
                      ? 'Lưu thay đổi'
                      : 'Lưu bản nháp'}
              </button>
            </div>
          </fieldset>
        </form>
      )}
    </dialog>
  );
}
