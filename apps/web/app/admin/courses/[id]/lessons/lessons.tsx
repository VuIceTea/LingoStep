'use client';
import { positionMenu } from '../../../menu-position';
import { useState, useEffect, useRef, type ReactNode } from 'react';
import { Icon, type SymbolName } from '../../../icons';
import { img, labels, norm } from '../../client';
import {
  duration,
  num,
  size,
  send,
  downloadDoc,
  type Data,
  type Lesson,
} from './client';
import Editor from './editor';
import './lessons.css';
const filters = [
  'Tất cả bài học',
  'Có video',
  'Có tài liệu',
  'Bắt buộc',
  'Tùy chọn',
];
type Mode = 'create' | 'edit' | 'view' | 'more' | 'remove';
const titles = {
  create: 'Thêm bài học',
  edit: 'Chỉnh sửa bài học',
  view: 'Xem trước bài học',
  more: 'Thao tác bài học',
  remove: 'Xóa bài học?',
};
function Video({
  course,
  l,
  cover,
}: {
  course: string;
  l: Lesson;
  cover: string;
}) {
  const [src, set] = useState(''),
    [err, fail] = useState('');
  async function play() {
    try {
      set((await send<{ url: string }>(course, 'preview', l.id)).url);
    } catch (e) {
      fail((e as Error).message);
    }
  }
  return (
    <>
      <div className="learn">
        {src ? (
          l.media?.kind === 'image' ? (
            <img alt="" src={src} />
          ) : (
            <video
              controls
              autoPlay
              src={src}
              onError={() => {
                fail('Không phát được tệp. Vui lòng thử lại.');
                set('');
              }}
            />
          )
        ) : (
          <>
            <img alt="" src={cover} />
            {l.media && (
              <>
                <button className="play" aria-label="Phát media" onClick={play}>
                  <Icon n="play" />
                </button>
                <time>{duration(l)}</time>
              </>
            )}
          </>
        )}
      </div>
      {err && !src && <p className="warn">{err}</p>}
    </>
  );
}
export default function Lessons({ course }: { course: string }) {
  const [data, set] = useState<Data>(),
    [selected, pick] = useState(''),
    [q, search] = useState(''),
    [filter, choose] = useState(0),
    [menu, pop] = useState(false),
    [moving, arrange] = useState(false),
    [mode, show] = useState<Mode>(),
    [busy, lock] = useState(false),
    [error, fail] = useState(''),
    [msg, notify] = useState(''),
    [revision, reload] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null),
    drag = useRef(-1),
    preview = useRef<HTMLElement>(null);
  useEffect(() => {
    let live = true;
    send<Data>(course, 'list')
      .then((d) => {
        if (live) {
          set(d);
          fail('');
        }
      })
      .catch((e) => {
        if (live) fail(e.message);
      })
      .finally(() => {
        if (live) lock(false);
      });
    return () => {
      live = false;
    };
  }, [course, revision]);
  useEffect(() => {
    const fn = (e: Event) => {
      search((e as CustomEvent<string>).detail);
      arrange(false);
    };
    window.addEventListener('admin-search', fn);
    return () => window.removeEventListener('admin-search', fn);
  }, []);
  useEffect(() => {
    if (mode) {
      dialog.current?.showModal();
      if (dialog.current) dialog.current.scrollTop = 0;
    } else dialog.current?.close();
  }, [mode]);
  useEffect(() => {
    if (msg) {
      const t = setTimeout(() => notify(''), 3000);
      return () => clearTimeout(t);
    }
  }, [msg]);
  const list = data?.lessions || [],
    cur = list.find((l) => l.id === selected) || list[0],
    cover = img(data?.cover);
  const visible = list.filter(
    (l) =>
      norm(l.title).includes(norm(q.trim())) &&
      [
        true,
        l.media?.kind === 'video',
        l.documents.length,
        l.is_required,
        !l.is_required,
      ][filter],
  );
  function clear() {
    search('');
    choose(0);
  }
  function close() {
    show(undefined);
    fail('');
  }
  function done(id: string, text: string) {
    close();
    clear();
    pick(id);
    notify(text);
    reload((v) => v + 1);
  }
  async function remove() {
    lock(true);
    try {
      await send(course, 'remove', cur.id);
      done('', 'Đã xóa bài học');
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  async function move(i: number, j: number) {
    if (busy || i === j || i < 0 || j < 0 || j >= list.length || filter || q)
      return;
    const rows = list.slice();
    rows.splice(j, 0, rows.splice(i, 1)[0]);
    lock(true);
    try {
      await send(course, 'order', '', { lessonIds: rows.map((l) => l.id) });
      done(list[i].id, 'Đã cập nhật thứ tự bài học');
    } catch (e) {
      fail((e as Error).message);
      lock(false);
    }
  }
  function select(l: Lesson, m?: Mode) {
    pick(l.id);
    if (m) {
      fail('');
      show(m);
    } else if (innerWidth <= 1090)
      preview.current?.scrollIntoView({ behavior: 'smooth' });
  }
  function btn(n: SymbolName, t: string, fn: () => void, disabled = false) {
    return (
      <button
        title={t}
        aria-label={t}
        disabled={disabled || busy}
        onClick={(e) => {
          e.stopPropagation();
          fn();
        }}
      >
        <Icon n={n} />
      </button>
    );
  }
  function details(l: Lesson): ReactNode {
    return (
      <>
        <Video
          key={l.id + (l.media_id || '')}
          course={course}
          l={l}
          cover={cover}
        />
        <h3>
          Bài {num(l.position)}. {l.title}
        </h3>
        <div className="meta">
          <Icon n="check" />
          {l.is_required ? 'Bắt buộc' : 'Tùy chọn'}
        </div>
        <p className="desc">{l.content_md}</p>
        <h3>Tài liệu đính kèm ({l.documents.length})</h3>
        {l.documents.map((d) => (
          <button
            key={d.id}
            className="doc"
            onClick={() =>
              downloadDoc(course, l.id, d).catch((e) => fail(e.message))
            }
          >
            <Icon n="paper" />
            <strong>
              {d.name}
              <small>{size(d.size)}</small>
            </strong>
            <Icon n="download" />
          </button>
        ))}
        {!l.documents.length && <p className="desc">Chưa có tài liệu.</p>}
      </>
    );
  }
  return (
    <main id="lm">
      <div className="trail">
        <a href="/admin/courses">Khóa học</a>
        <Icon n="next" />
        Nội dung khóa học
      </div>
      <div className="title">
        <div>
          <h1>Quản lý nội dung khóa học</h1>
          <p>Thêm bài học, sắp xếp thứ tự và quản lý học liệu.</p>
        </div>
        <div className="flex">
          <button
            className="btn white"
            disabled={!cur || busy}
            onClick={() => select(cur, 'view')}
          >
            <Icon n="eye" />
            Xem trước
          </button>
          <button
            className="btn solid"
            disabled={!data || busy}
            onClick={() => show('create')}
          >
            <Icon n="create" />
            Thêm bài học
          </button>
        </div>
      </div>
      {error && !mode && (
        <p className="warn" role="alert">
          {error}{' '}
          <button className="link" onClick={() => reload((v) => v + 1)}>
            Tải lại
          </button>
        </p>
      )}
      {!data ? (
        !error && 'Đang tải…'
      ) : (
        <>
          <section className="box coursebar">
            <img alt="" src={cover} />
            <div>
              <span className={'tag ' + data.status}>
                {labels[data.status]}
              </span>
              <h2>{data.title}</h2>
              <div className="meta">
                <Icon n="users" />
                {data._count.enrollments.toLocaleString('vi-VN')} học viên
              </div>
            </div>
            <div className="lmstat">
              {(['book', 'video', 'paper'] as const).map((n, i) => (
                <div key={n}>
                  <Icon n={n} />
                  <b>
                    {
                      [
                        list.length,
                        list.filter((l) => l.media?.kind === 'video').length,
                        list.reduce((sum, l) => sum + l.documents.length, 0),
                      ][i]
                    }
                  </b>
                  <small>{['Bài học', 'Video', 'Tài liệu'][i]}</small>
                </div>
              ))}
            </div>
          </section>
          <div className="workspace">
            <section className="box lmcard">
              <div className="lmhead">
                <h2>
                  Danh sách bài học <em>{visible.length}</em>
                </h2>
                <button
                  className="link"
                  onClick={() => {
                    clear();
                    arrange(!moving);
                  }}
                >
                  <Icon n={moving ? 'check' : 'sort'} />
                  {moving ? 'Xong' : 'Sắp xếp'}
                </button>
              </div>
              <div className="lmtools">
                <label className="search">
                  <Icon n="search" />
                  <input
                    type="search"
                    value={q}
                    disabled={moving}
                    onChange={(e) => search(e.target.value)}
                    placeholder="Tìm tên bài học…"
                  />
                </label>
                <div
                  className="menu14"
                  onBlur={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget)) pop(false);
                  }}
                >
                  <button
                    className="mini"
                    disabled={moving}
                    onClick={() => pop(!menu)}
                  >
                    <Icon n="test" />
                    {filters[filter]}
                    <Icon n="down" />
                  </button>
                  {menu && (
                    <div ref={positionMenu} className="pop">
                      {filters.map((f, i) => (
                        <button
                          key={f}
                          className={filter === i ? 'on' : ''}
                          onClick={() => {
                            choose(i);
                            pop(false);
                          }}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              {visible.map((l, i) => (
                <div
                  key={l.id}
                  className={'lrow ' + (l === cur ? 'focus' : '')}
                  draggable={!q && !filter && !busy}
                  onClick={() => select(l)}
                  onDragStart={(e) => {
                    drag.current = i;
                    e.dataTransfer.setData('text/plain', l.id);
                  }}
                  onDragOver={(e) => {
                    if (drag.current >= 0) {
                      e.preventDefault();
                      e.currentTarget.classList.add('over');
                    }
                  }}
                  onDragLeave={(e) => e.currentTarget.classList.remove('over')}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.currentTarget.classList.remove('over');
                    void move(drag.current, i);
                    drag.current = -1;
                  }}
                  onDragEnd={() => {
                    drag.current = -1;
                    document
                      .querySelectorAll('#lm .over')
                      .forEach((el) => el.classList.remove('over'));
                  }}
                >
                  <span className="grip">
                    <Icon n="drag" />
                  </span>
                  <img className="thumb" draggable={false} alt="" src={cover} />
                  <button className="textbtn">
                    Bài {num(l.position)}. {l.title}
                    <span className="meta">
                      {l.media && (
                        <>
                          <Icon n="video" />
                          {duration(l)} ·{' '}
                        </>
                      )}
                      <Icon n="paper" />
                      {l.documents.length} tài liệu
                    </span>
                  </button>
                  <div className="actions">
                    {moving ? (
                      <>
                        {btn('rise', 'Đưa lên', () => move(i, i - 1), !i)}
                        {btn(
                          'down',
                          'Đưa xuống',
                          () => move(i, i + 1),
                          i === list.length - 1,
                        )}
                      </>
                    ) : (
                      <>
                        {btn('edit', 'Chỉnh sửa', () => select(l, 'edit'))}
                        {btn('more', 'Thao tác khác', () => select(l, 'more'))}
                      </>
                    )}
                  </div>
                </div>
              ))}
              <p className="tip44">
                {!visible.length
                  ? list.length
                    ? 'Không có bài học phù hợp.'
                    : 'Chọn Thêm bài học để bắt đầu.'
                  : moving
                    ? 'Dùng mũi tên để di chuyển từng bài học.'
                    : q || filter
                      ? 'Xóa bộ lọc để kéo thả đổi thứ tự.'
                      : 'Kéo thả từng bài học hoặc chọn Sắp xếp để đổi thứ tự.'}
              </p>
            </section>
            <section className="box lmcard" ref={preview}>
              <div className="lmhead">
                <h2>Chi tiết bài học</h2>
                {cur && (
                  <div className="actions">
                    {btn('edit', 'Sửa bài học', () => select(cur, 'edit'))}
                  </div>
                )}
              </div>
              {cur ? (
                <>
                  {!mode && details(cur)}
                  <button
                    disabled={busy}
                    className="btn wide"
                    onClick={() => select(cur, 'edit')}
                  >
                    <Icon n="upload" />
                    Quản lý học liệu
                  </button>
                </>
              ) : (
                'Khóa học chưa có bài học.'
              )}
            </section>
          </div>
        </>
      )}
      <dialog
        id="dialog"
        ref={dialog}
        aria-labelledby="head44"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) close();
        }}
      >
        {mode && (
          <>
            <div className="lmhead">
              <h2 id="head44">{titles[mode]}</h2>
              <div className="actions">{btn('close', 'Đóng', close)}</div>
            </div>
            {mode === 'create' || mode === 'edit' ? (
              <Editor
                course={course}
                l={mode === 'edit' ? cur : undefined}
                count={list.length}
                close={close}
                lock={lock}
                saved={(id) => done(id, 'Đã lưu bài học')}
              />
            ) : mode === 'view' ? (
              details(cur)
            ) : mode === 'more' ? (
              <>
                <h3>{cur.title}</h3>
                <button className="entry" onClick={() => show('view')}>
                  <Icon n="eye" /> Xem trước
                </button>
                <button className="entry" onClick={() => show('edit')}>
                  <Icon n="edit" /> Chỉnh sửa
                </button>
                <button
                  className="entry"
                  onClick={() => {
                    close();
                    clear();
                    arrange(true);
                  }}
                >
                  <Icon n="sort" /> Sắp xếp thứ tự
                </button>
                <button className="entry warn" onClick={() => show('remove')}>
                  <Icon n="del" /> Xóa bài học
                </button>
              </>
            ) : (
              <>
                <p>
                  Xóa vĩnh viễn bài “{cur.title}”? Các tệp đính kèm vẫn được giữ trong thư viện media.
                </p>
                <div className="actions44">
                  <button className="btn white" disabled={busy} onClick={close}>
                    Hủy
                  </button>
                  <button
                    className="btn solid"
                    disabled={busy}
                    onClick={remove}
                  >
                    Xóa bài
                  </button>
                </div>
              </>
            )}
            {error && (
              <p className="warn" role="alert">
                {error}
              </p>
            )}
          </>
        )}
      </dialog>
      {msg && (
        <div role="status" className="toast44">
          {msg}
        </div>
      )}
    </main>
  );
}
