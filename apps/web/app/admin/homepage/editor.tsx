'use client';
import {
  useState,
  useEffect,
  useRef,
  type CSSProperties,
  type DragEvent,
} from 'react';
import {
  PiEyeLight,
  PiUploadSimpleLight,
  PiPlusLight,
  PiCaretLeftLight,
  PiCaretRightLight,
  PiTrashLight,
  PiPencilSimpleLineLight,
  PiImageLight,
  PiSquaresFourLight,
  PiBookOpenLight,
  PiClipboardTextLight,
  PiStackLight,
  PiLightningLight,
  PiArrowCounterClockwiseLight,
  PiXLight,
  PiArrowUpLight,
  PiArrowDownLight,
} from 'react-icons/pi';
import {
  initial,
  meta,
  pictures,
  palette,
  type Slide,
  type Area,
  type Content,
} from '../../home/content';
const path = '/api/auth/admin-homepage';
const icons = [
  PiImageLight,
  PiSquaresFourLight,
  PiBookOpenLight,
  PiClipboardTextLight,
  PiStackLight,
  PiLightningLight,
];
function Hero({ b, list }: { b: Slide; list: Slide[] }) {
  const [paper, ink] = palette(b.img);
  return (
    <div
      className="hero40"
      style={{ '--paper': paper, '--ink': ink } as CSSProperties}
    >
      <img src={b.img} alt="" />
      <div className="copy40">
        <b>{b.tag}</b>
        <h3>
          {b.title}
          <span>{b.accent}</span>
        </h3>
        <p>{b.desc}</p>
        <a
          className="link40"
          href={b.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          {b.cta}　→
        </a>
      </div>
      <div className="dots40">
        {list.map((x, i) => (
          <i key={i} className={b === x ? 'chosen' : ''} />
        ))}
      </div>
    </div>
  );
}
function Toggle({
  on,
  label,
  click,
}: {
  on: boolean;
  label: string;
  click: () => void;
}) {
  return (
    <button
      className="switch40"
      aria-label={label}
      role="switch"
      aria-checked={on}
      onClick={click}
    />
  );
}
export default function Editor() {
  const [doc, setDoc] = useState(initial),
    [saved, setSaved] = useState(initial),
    [live, setLive] = useState<Content | null>(null),
    [rev, setRev] = useState(-1),
    [msg, say] = useState('Đang tải…'),
    [busy, setBusy] = useState(false),
    [idx, select] = useState(0),
    [q, search] = useState(''),
    [edit, setEdit] = useState<Slide | Area | null>(null),
    [pos, setPos] = useState(0),
    [phone, setPhone] = useState(false),
    [preview, show] = useState(0),
    [error, warn] = useState('');
  const dialog = useRef<HTMLDialogElement>(null),
    drag = useRef<{ key: keyof Content; i: number } | null>(null);
  const { banners, areas } = doc,
    b = banners[idx],
    enabled = banners.filter((x) => x.on),
    dirty = doc !== saved;
  useEffect(() => {
    const abort = new AbortController();
    fetch(path, { signal: abort.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const d = await r.json();
        const content = d.draft ?? d.published ?? initial;
        setDoc(content);
        setSaved(content);
        setLive(d.published);
        setRev(d.revision);
        say(d.draft ? 'Đã tải bản lưu gần nhất' : 'Bố cục mẫu · Chưa xuất bản');
      })
      .catch(() => {
        if (!abort.signal.aborted)
          say(
            'Không thể tải trang chủ. Hãy kiểm tra quyền quản trị và tải lại.',
          );
      });
    function find(e: Event) {
      search((e as CustomEvent<string>).detail.trim().toLowerCase());
    }
    window.addEventListener('admin-search', find);
    return () => {
      abort.abort();
      window.removeEventListener('admin-search', find);
    };
  }, []);
  useEffect(() => {
    function leave(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    if (dirty) window.addEventListener('beforeunload', leave);
    return () => window.removeEventListener('beforeunload', leave);
  }, [dirty]);
  async function save(action: 'draft' | 'publish') {
    if (action === 'publish') {
      if (
        !areas.some((a) => a.on && a.sym !== 'bolt') ||
        (!enabled.length && areas.some((a) => a.sym === 'media' && a.on))
      )
        return alert(
          'Hãy bật khu vực nội dung và ít nhất một banner nếu hiển thị Banner chính.',
        );
      if (!confirm('Xuất bản bố cục này lên trang chủ công khai?')) return;
    }
    setBusy(true);
    try {
      const r = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: doc, revision: rev, action }),
      });
      if (!r.ok)
        throw Error(
          r.status === 409
            ? 'Có thay đổi từ phiên khác. Hãy tải lại trang.'
            : 'Không thể lưu. Kiểm tra nội dung và quyền quản trị.',
        );
      setRev((await r.json()).revision);
      setSaved(doc);
      if (action === 'publish') setLive(doc);
      say(action === 'publish' ? 'Đã xuất bản trang chủ' : 'Đã lưu bản nháp');
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Không thể lưu');
    } finally {
      setBusy(false);
    }
  }
  function move(key: keyof Content, i: number, j: number) {
    const arr = [...doc[key]];
    if (j < 0 || j >= arr.length || j === i) return;
    arr.splice(j, 0, arr.splice(i, 1)[0]);
    if (key === 'banners') select(arr.indexOf(b));
    setDoc({ ...doc, [key]: arr });
  }
  function attrs(key: keyof Content, i: number) {
    return {
      draggable: true,
      onDragStart: (e: DragEvent) => {
        drag.current = { key, i };
        e.dataTransfer.setData('text/plain', String(i));
      },
      onDragOver: (e: DragEvent) => {
        if (drag.current?.key === key) {
          e.preventDefault();
          e.currentTarget.classList.add('drop40');
        }
      },
      onDragLeave: (e: DragEvent) => e.currentTarget.classList.remove('drop40'),
      onDragEnd: () => {
        drag.current = null;
      },
      onDrop: (e: DragEvent) => {
        e.preventDefault();
        e.currentTarget.classList.remove('drop40');
        if (drag.current?.key === key) move(key, drag.current.i, i);
        drag.current = null;
      },
    };
  }
  function open(item: Area | Slide | null = null, i = 0) {
    setEdit(item);
    setPos(i);
    warn('');
    show(0);
    setPhone(false);
    dialog.current?.showModal();
  }
  async function upload(file: File) {
    if (file.size > 5242880) return warn('Ảnh vượt quá 5 MB.');
    const form = new FormData();
    form.set('file', file);
    setBusy(true);
    warn('');
    try {
      const r = await fetch('/api/auth/admin-courses', {
        method: 'POST',
        body: form,
      });
      if (!r.ok) throw Error();
      const { cover } = await r.json();
      if (!cover) throw Error();
      setEdit((current) =>
        current && 'img' in current
          ? { ...current, img: '/home/' + cover + '.webp' }
          : current,
      );
    } catch {
      warn(
        'Không thể tải ảnh. Kiểm tra định dạng JPEG, PNG, WebP và quyền tải ảnh.',
      );
    } finally {
      setBusy(false);
    }
  }
  function field(key: string, label: string, max: number, required = false) {
    if (!edit) return null;
    const value = edit[key as keyof typeof edit] as string;
    const props = {
      required,
      maxLength: max,
      value,
      onChange: (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
      ) => setEdit({ ...edit, [key]: e.target.value }),
    };
    return (
      <label className={max >= 300 ? 'full40' : ''}>
        {label}
        {key === 'desc' || key === 'items' ? (
          <textarea {...props} />
        ) : (
          <input {...props} />
        )}
      </label>
    );
  }
  function arrows(key: keyof Content, i: number) {
    return (
      <>
        <button
          className="icon40"
          title="Đưa lên trước"
          disabled={!i}
          onClick={() => move(key, i, i - 1)}
        >
          <PiArrowUpLight />
        </button>
        <button
          className="icon40"
          title="Đưa ra sau"
          disabled={i === doc[key].length - 1}
          onClick={() => move(key, i, i + 1)}
        >
          <PiArrowDownLight />
        </button>
      </>
    );
  }
  if (rev < 0) return <main>{msg}</main>;
  return (
    <main id="home40">
      <div className="split40">
        <div>
          <h1>Quản lý trang chủ</h1>
          <p>Quản lý banner, nội dung và thứ tự hiển thị cho học viên.</p>
        </div>
        <div className="actions40">
          <button className="bt40" onClick={() => open()}>
            <PiEyeLight /> Xem trước
          </button>
          <button
            className="mint40"
            disabled={busy || !dirty}
            onClick={() => save('draft')}
          >
            Lưu nháp
          </button>
          <button
            className="primary40"
            disabled={busy}
            onClick={() => save('publish')}
          >
            <PiUploadSimpleLight /> Xuất bản
          </button>
        </div>
      </div>
      <div className="layout40" inert={busy}>
        <div className="box40">
          <div className="split40">
            <h2>
              Banner chính <span className="count40">{banners.length}</span>
            </h2>
            <button
              className="mint40"
              disabled={banners.length >= 12}
              onClick={() =>
                open(
                  {
                    ...initial.banners[0],
                    name: '',
                    title: '',
                    tag: '',
                    accent: '',
                    desc: '',
                  },
                  banners.length,
                )
              }
            >
              <PiPlusLight /> Thêm banner
            </button>
          </div>
          <div className="strip40">
            <div className="line40">
              <strong>
                {String(idx + 1).padStart(2, '0')}　{b.name}
              </strong>
              <span className={'badge40 ' + (b.on ? '' : 'off40')}>
                {b.on ? 'Đang bật' : 'Đã ẩn'}
              </span>
            </div>
            <div className="line40">
              <button
                className="icon40"
                title="Trước"
                onClick={() =>
                  select((idx + banners.length - 1) % banners.length)
                }
              >
                <PiCaretLeftLight />
              </button>
              <button
                className="icon40"
                title="Sau"
                onClick={() => select((idx + 1) % banners.length)}
              >
                <PiCaretRightLight />
              </button>
            </div>
          </div>
          <Hero b={b} list={banners} />
          <div className="thumbs40">
            {banners.map(
              (x, i) =>
                [x.name, x.title, x.desc, x.tag]
                  .join(' ')
                  .toLowerCase()
                  .includes(q) && (
                  <button
                    key={i}
                    {...attrs('banners', i)}
                    className={i === idx ? 'chosen' : ''}
                    onClick={() => select(i)}
                  >
                    <img draggable={false} src={x.img} alt="" />
                    <span>
                      {x.name}
                      {!x.on && ' · Ẩn'}
                    </span>
                  </button>
                ),
            )}
          </div>
          <div className="split40 bottom40">
            <div className="flex40">
              <Toggle
                label="Hiển thị banner"
                on={b.on}
                click={() =>
                  setDoc({
                    ...doc,
                    banners: banners.map((x) =>
                      x === b ? { ...b, on: !b.on } : x,
                    ),
                  })
                }
              />{' '}
              Hiển thị
            </div>
            <div className="line40">
              {arrows('banners', idx)}
              <button
                title="Xóa banner"
                className="danger40"
                disabled={banners.length < 2}
                onClick={() => {
                  if (confirm('Xóa banner ' + b.name + '?')) {
                    select(0);
                    setDoc({ ...doc, banners: banners.filter((x) => x !== b) });
                  }
                }}
              >
                <PiTrashLight />
              </button>
              <button className="plain40" onClick={() => open(b, idx)}>
                <PiPencilSimpleLineLight /> Chỉnh sửa
              </button>
            </div>
          </div>
        </div>
        <div className="box40">
          <div className="split40">
            <h2>Khu vực hiển thị</h2>
            <span className="badge40">
              {areas.filter((x) => x.on).length} / {areas.length} bật
            </span>
          </div>
          <p className="hint40">Kéo thả để thay đổi thứ tự trên trang chủ.</p>
          {areas.map((a, i) => {
            const k = meta.findIndex((x) => x[1] === a.sym),
              [name, , color] = meta[k],
              Icon = icons[k];
            return (
              [name, a.title, a.items, a.desc]
                .join(' ')
                .toLowerCase()
                .includes(q) && (
                <div key={a.sym} className="row40" {...attrs('areas', i)}>
                  <span className="handle40">⠿</span>
                  <span className="order40">{arrows('areas', i)}</span>
                  <span
                    className="sym40"
                    style={{ '--c': color } as CSSProperties}
                  >
                    <Icon />
                  </span>
                  <div className="text40">
                    <b>{name}</b>
                    <small>
                      {!a.on
                        ? 'Đã ẩn'
                        : !k
                          ? enabled.length + ' banner đang bật'
                          : 'Vị trí ' + (i + 1)}
                    </small>
                  </div>
                  <button
                    className="icon40"
                    title={'Chỉnh sửa ' + name}
                    onClick={() => (k ? open(a, i) : open(b, idx))}
                  >
                    <PiPencilSimpleLineLight />
                  </button>
                  <Toggle
                    label={name}
                    on={a.on}
                    click={() =>
                      setDoc({
                        ...doc,
                        areas: areas.map((x) =>
                          x === a ? { ...x, on: !x.on } : x,
                        ),
                      })
                    }
                  />
                </div>
              )
            );
          })}
          <div className="note40">
            <PiEyeLight />
            Thay đổi chỉ hiển thị trên trang chủ sau khi xuất bản.
          </div>
        </div>
      </div>
      <div className="split40">
        <span role="status" className="hint40">
          {busy ? 'Đang lưu…' : dirty ? 'Có thay đổi chưa lưu' : msg}
        </span>
        <button
          className="plain40"
          disabled={busy}
          onClick={() => {
            if (
              confirm(
                'Thay bố cục đang chỉnh sửa bằng bản đã xuất bản hoặc mẫu ban đầu?',
              )
            ) {
              setDoc(live ?? initial);
              select(0);
              say('Đã khôi phục bố cục');
            }
          }}
        >
          <PiArrowCounterClockwiseLight /> Khôi phục bản đã xuất bản
        </button>
      </div>
      <dialog
        ref={dialog}
        id="pop40"
        className={edit ? '' : phone ? 'phone40' : 'wide40'}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <div className="split40">
          <h2>
            {!edit
              ? 'Xem trước trang chủ'
              : 'img' in edit
                ? pos === banners.length
                  ? 'Thêm banner'
                  : 'Chỉnh sửa banner'
                : 'Chỉnh sửa khu vực'}
          </h2>
          <button
            className="icon40"
            title="Đóng"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            <PiXLight />
          </button>
        </div>
        {edit ? (
          <form
            inert={busy}
            onSubmit={(e) => {
              e.preventDefault();
              if (
                !edit.title.trim() ||
                ('img' in edit && (!edit.cta.trim() || !edit.name.trim()))
              )
                return warn('Vui lòng nhập đủ thông tin.');
              if (edit.url && !/^\/(?!\/)[^\\\s\x00-\x1f]*$/.test(edit.url))
                return warn('Dùng đường dẫn nội bộ, ví dụ /courses.');
              if ('img' in edit) {
                const next = [...banners];
                next[pos] = edit;
                setDoc({ ...doc, banners: next });
                select(pos);
              } else {
                const next = [...areas];
                next[pos] = edit;
                setDoc({ ...doc, areas: next });
              }
              dialog.current?.close();
            }}
          >
            <div className="fields40">
              {'img' in edit ? (
                <>
                  {field('name', 'Tên banner', 50, true)}
                  {field('tag', 'Dòng giới thiệu', 70)}
                  {field('title', 'Tiêu đề', 70, true)}
                  {field('accent', 'Chữ nổi bật', 70)}
                  {field('desc', 'Mô tả', 350)}
                  {field('cta', 'Nội dung nút', 45, true)}
                  {field('url', 'Đường dẫn', 300, true)}
                  <div className="full40">
                    <b>Ảnh banner</b>
                    <div className="pictures40">
                      {Array.from(
                        new Set([
                          ...pictures,
                          ...banners.map((x) => x.img),
                          edit.img,
                        ]),
                      ).map((img) => (
                        <button
                          type="button"
                          key={img}
                          className={img === edit.img ? 'chosen' : ''}
                          onClick={() => setEdit({ ...edit, img })}
                        >
                          <img src={img} alt="Chọn ảnh" />
                        </button>
                      ))}
                    </div>
                    <label
                      className="mint40"
                      style={{
                        cursor: 'pointer',
                        display: 'inline-flex',
                        flexDirection: 'row',
                        alignItems: 'center',
                      }}
                    >
                      <PiUploadSimpleLight />
                      {busy ? 'Đang tải…' : 'Tải ảnh từ máy'}
                      <input
                        hidden
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={busy}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void upload(f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <small className="hint40">
                      JPEG, PNG hoặc WebP · Tối đa 5 MB · Ảnh tải lên có đường
                      dẫn công khai.
                    </small>
                  </div>
                </>
              ) : (
                <>
                  {field('title', 'Tiêu đề', 100, true)}
                  {field('desc', 'Mô tả', 350)}
                  {field(
                    'items',
                    edit.sym === 'bolt'
                      ? 'Nội dung nút'
                      : 'Tên các mục, cách nhau bằng dấu phẩy',
                    400,
                    true,
                  )}
                  {field('url', 'Đường dẫn nội bộ', 300, true)}
                  {edit.sym === 'grid' && (
                    <small className="full40">
                      Ba lối tắt đầu lần lượt mở Khóa học, Luyện thi và
                      Flashcard.
                    </small>
                  )}
                </>
              )}
            </div>
            <p role="alert" className="danger40">
              {error}
            </p>
            <div className="actions40" style={{ justifyContent: 'end' }}>
              <button
                type="button"
                className="bt40"
                disabled={busy}
                onClick={() => dialog.current?.close()}
              >
                Hủy
              </button>
              <button className="primary40" disabled={busy}>
                Áp dụng
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="actions40" style={{ margin: '16px 0' }}>
              <button className="mint40" onClick={() => setPhone(!phone)}>
                {phone ? 'Máy tính' : 'Điện thoại'}
              </button>
              {enabled.length > 1 && (
                <button
                  className="plain40"
                  onClick={() => show((preview + 1) % enabled.length)}
                >
                  Banner tiếp theo <PiCaretRightLight />
                </button>
              )}
            </div>
            {areas
              .filter((a) => a.on)
              .map((a) =>
                a.sym === 'media' ? (
                  enabled[preview] && (
                    <Hero key={a.sym} b={enabled[preview]} list={enabled} />
                  )
                ) : (
                  <div className="mini40" key={a.sym}>
                    <h3>{a.title}</h3>
                    <p>{a.desc}</p>
                    <div>
                      {(a.sym === 'bolt' ? [a.items] : a.items.split(',')).map(
                        (t, i) => (
                          <article key={i}>
                            <b>{t}</b>
                          </article>
                        ),
                      )}
                    </div>
                  </div>
                ),
              )}
          </>
        )}
      </dialog>
    </main>
  );
}
