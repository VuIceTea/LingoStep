'use client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Icon, type SymbolName } from '../icons';
import { Dropdown } from '../question-bank/dropdown';
import '../users/accounts.css';
import '../question-bank/bank.css';
import './flashcards.css';
type Word = {
  id: string;
  front: string;
  back: string;
  phonetic: string;
  part_of_speech: string;
  example: string;
  image_id: string | null;
  audio_id: string | null;
};
type Deck = {
  id: string;
  name: string;
  category: string;
  published: boolean;
  revision: number;
  cover_id: string | null;
  updated_at: string;
  words: Word[];
};
type Line = { line: number; values: string[]; errors: string[] };
type Mode = 'deck' | 'words' | 'preview' | 'word' | 'remove' | 'import' | 'all';
const url = '/api/auth/admin-flashcards',
  media = (id: string) => '/api/auth/flashcard-media?id=' + id;
const categories = { TOEIC: 'TOEIC', IELTS: 'IELTS', 'Giao tiếp': 'Giao tiếp' },
  statuses = { published: 'Đã xuất bản', draft: 'Bản nháp' };
const parts = [
  'Danh từ',
  'Động từ',
  'Tính từ',
  'Trạng từ',
  'Đại từ',
  'Giới từ',
  'Liên từ',
  'Thán từ',
  'Cụm từ',
];
async function request<T>(path = url, body?: object): Promise<T> {
  const form = body instanceof FormData;
  const r = await fetch(path, {
    method: body ? 'POST' : 'GET',
    cache: 'no-store',
    headers: form ? {} : { 'Content-Type': 'application/json' },
    body: form ? body : JSON.stringify(body),
  });
  if (!r.ok)
    throw Error(
      (
        {
          400: 'Kiểm tra dữ liệu, loại tệp và trạng thái bộ thẻ.',
          403: 'Cần quyền quản trị.',
          409: 'Từ đã tồn tại hoặc bộ thẻ đã thay đổi. Kiểm tra lại và tải lại trang.',
          413: 'Tệp quá lớn.',
          503: 'Không kết nối được kho lưu trữ hoặc máy chủ.',
        } as Record<number, string>
      )[r.status] || 'Không thực hiện được thao tác. Vui lòng thử lại.',
    );
  return r.json();
}
function Btn({
  label,
  icon,
  on,
  solid = false,
  round = false,
  disabled = false,
}: {
  label: string;
  icon: SymbolName;
  on: () => void;
  solid?: boolean;
  round?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={round ? 'round' : 'btn ' + (solid ? 'solid' : 'white')}
      onClick={on}
      disabled={disabled}
    >
      <Icon n={icon} />
      {!round && label}
    </button>
  );
}
function Upload({
  audio = false,
  value,
  change,
}: {
  audio?: boolean;
  value: string | null;
  change: (x: string | null) => void;
}) {
  const [file, set] = useState<File>(),
    [preview, show] = useState('');
  useEffect(() => {
    if (!file) return;
    const local = URL.createObjectURL(file);
    show(local);
    return () => URL.revokeObjectURL(local);
  }, [file]);
  const src = file ? preview : value ? media(value) : '';
  return (
    <div>
      <label className="upload55">
        {src && !audio ? (
          <img alt="" src={src} />
        ) : (
          <Icon n={audio ? 'headset' : 'media'} />
        )}
        {file?.name || (audio ? 'Chọn audio từ máy' : 'Chọn ảnh từ máy')}
        <small>{audio ? 'MP3, WAV · 50 MB' : 'JPG, PNG, WebP · 5 MB'}</small>
        <input
          name={audio ? 'audio' : 'image'}
          type="file"
          accept={
            audio
              ? 'audio/mpeg,audio/wav,.wav'
              : 'image/jpeg,image/webp,image/png'
          }
          onChange={(e) => set(e.target.files?.[0])}
        />
      </label>
      {src && audio && <audio controls src={src} />}
      {src && (
        <button
          type="button"
          className="link"
          onClick={(e) => {
            const input = e.currentTarget.parentElement?.querySelector('input');
            if (input) input.value = '';
            set(undefined);
            change(null);
          }}
        >
          Gỡ {audio ? 'audio' : 'ảnh'}
        </button>
      )}
    </div>
  );
}
async function upload(form: FormData, key: string, current: string | null) {
  const f = form.get(key);
  if (!(f instanceof File) || !f.name) return current;
  if (!f.size || f.size > (key === 'audio' ? 50 : 5) * 1048576)
    throw Error('Tệp trống hoặc vượt dung lượng cho phép.');
  const body = new FormData();
  body.append('file', f);
  return (
    await request<{ id: string }>(
      '/api/auth/admin-media?action=' + (key === 'audio' ? 'audio' : 'images'),
      body,
    )
  ).id;
}
export default function Flashcards() {
  const [list, set] = useState<Deck[]>([]),
    [busy, wait] = useState(true),
    [err, fail] = useState(''),
    [mode, view] = useState<Mode>(),
    [id, pick] = useState(''),
    [wordId, choose] = useState(''),
    [page, go] = useState(0),
    [query, search] = useState(''),
    [category, filter] = useState(''),
    [status, state] = useState(''),
    [index, jump] = useState(0),
    [back, flip] = useState(false),
    [file, select] = useState<File>(),
    [lines, check] = useState<Line[]>([]),
    [kind, categoryOf] = useState('TOEIC'),
    [published, publish] = useState('draft'),
    [part, pos] = useState('Danh từ'),
    [image, picture] = useState<string | null>(null),
    [audio, sound] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null),
    player = useRef<HTMLAudioElement | null>(null);
  const deck = list.find((d) => d.id === id),
    word = deck?.words.find((w) => w.id === wordId),
    card = deck?.words[index];
  const q = query.trim().toLowerCase();
  const filtered = list.filter(
    (d) =>
      (!category || category === d.category) &&
      (!status || d.published === (status === 'published')) &&
      (!q ||
        [d.name, ...d.words.flatMap((w) => [w.front, w.back])].some((x) =>
          x.toLowerCase().includes(q),
        )),
  );
  const count = list.filter((d) => d.published).length;
  function stop() {
    player.current?.pause();
    window.speechSynthesis?.cancel();
  }
  function open(m?: Mode, d?: Deck, w?: Word) {
    stop();
    fail('');
    view(m);
    pick(d?.id || '');
    choose(w?.id || '');
    jump(0);
    flip(false);
    select(undefined);
    check([]);
    categoryOf(d?.category || 'TOEIC');
    publish(d?.published ? 'published' : 'draft');
    pos(w?.part_of_speech || 'Danh từ');
    picture(m === 'deck' ? (d?.cover_id ?? null) : (w?.image_id ?? null));
    sound(w?.audio_id ?? null);
  }
  useEffect(() => {
    const el = dialog.current!;
    if (mode) {
      el.showModal();
      el.scrollTop = 0;
    } else el.close();
  }, [mode]);
  useEffect(() => {
    let alive = true;
    request<Deck[]>()
      .then((rows) => {
        if (alive) set(rows);
      })
      .catch((e) => {
        if (alive) fail(e.message);
      })
      .finally(() => {
        if (alive) wait(false);
      });
    return () => {
      alive = false;
      stop();
    };
  }, []);
  async function run(fn: () => Promise<void>) {
    wait(true);
    fail('');
    try {
      await fn();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function reset(s = '') {
    state(s);
    search('');
    filter('');
    go(0);
  }
  async function refresh(key: string) {
    const rows = await request<Deck[]>();
    set(rows);
    reset();
    open(
      'words',
      rows.find((x) => x.id === key),
    );
  }
  async function mutate(body: object) {
    const r = await request<{ id: string }>(url, {
      ...(deck ? { deckId: id, revision: deck.revision } : {}),
      ...body,
    });
    await refresh(r.id);
  }
  function save(form: FormData) {
    return run(async () => {
      const val = (k: string) => String(form.get(k) || '').trim();
      if (mode === 'deck') {
        if (!val('name')) throw Error('Nhập tên bộ thẻ.');
        if (published === 'published' && !deck?.words.length)
          throw Error('Lưu bản nháp và thêm từ trước khi xuất bản.');
        await mutate({
          action: deck ? 'update' : 'create',
          deck: {
            name: val('name'),
            category: kind,
            published: published === 'published',
            cover_id: await upload(form, 'image', image),
          },
        });
      } else {
        if (!val('front') || !val('back') || !val('phonetic'))
          throw Error('Vui lòng nhập từ, nghĩa và phiên âm.');
        if (
          deck?.words.some(
            (w) =>
              w.id !== wordId &&
              w.front.toLowerCase() === val('front').toLowerCase(),
          )
        )
          throw Error('Từ đã có trong bộ thẻ.');
        await mutate({
          action: 'word',
          id: wordId || undefined,
          word: {
            front: val('front'),
            back: val('back'),
            phonetic: val('phonetic'),
            part_of_speech: part,
            example: val('example'),
            image_id: await upload(form, 'image', image),
            audio_id: await upload(form, 'audio', audio),
          },
        });
      }
    });
  }
  function listen(w: Word) {
    stop();
    if (w.audio_id) {
      const p = new Audio(media(w.audio_id));
      player.current = p;
      void p.play().catch(() => fail('Không phát được audio.'));
    } else if (window.speechSynthesis) {
      const u = new SpeechSynthesisUtterance(w.front);
      u.lang = 'en-US';
      speechSynthesis.speak(u);
    } else fail('Trình duyệt chưa hỗ trợ đọc từ.');
  }
  function download(d?: Deck, template = false) {
    const p = new URLSearchParams({ action: template ? 'template' : 'export' });
    if (d) p.set('id', d.id);
    else if (!template) {
      if (query.trim()) p.set('search', query.trim());
      if (category) p.set('category', category);
      if (status) p.set('status', status);
    }
    void run(async () => {
      const r = await fetch(url + '?' + p);
      if (!r.ok) throw Error('Không tải được tệp Excel.');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(await r.blob());
      a.download = template
        ? 'LingoStep-Mau-Flashcard.xlsx'
        : 'LingoStep-Flashcard.xlsx';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    });
  }
  function sheet(f: File, commit = false) {
    if (!deck) return;
    check([]);
    select(f);
    void run(async () => {
      if (f.size > 2097152) throw Error('File Excel vượt 2 MB.');
      const body = new FormData();
      body.append('file', f);
      const result = await request<{ rows: Line[]; created: number }>(
        url +
          '?id=' +
          id +
          '&revision=' +
          deck.revision +
          '&action=' +
          (commit ? 'import' : 'preview'),
        body,
      );
      if (result.created) await refresh(id);
      else check(result.rows);
    });
  }
  function words(d: Deck) {
    return d.words.map((w, i) => (
      <div key={w.id} className="vocab55">
        {w.image_id ? (
          <img src={media(w.image_id)} alt="" />
        ) : (
          <span className={'face t' + (i % 6)}>
            {w.front[0]?.toUpperCase()}
          </span>
        )}
        <div>
          <b>{w.front}</b>
          <small>{w.phonetic}</small>
        </div>
        <div>
          {w.back}
          <small>{w.part_of_speech}</small>
        </div>
        <Btn
          label={w.audio_id ? 'Nghe audio' : 'Nghe giọng đọc trình duyệt'}
          icon="headset"
          round
          on={() => listen(w)}
        />
        <Btn label="Sửa từ" icon="edit" round on={() => open('word', d, w)} />
        <Btn label="Xóa từ" icon="del" round on={() => open('remove', d, w)} />
      </div>
    ));
  }
  const titles = {
    deck: deck ? 'Chỉnh sửa bộ thẻ' : 'Tạo bộ Flashcard',
    words: deck?.name,
    word: word ? 'Chỉnh sửa từ vựng' : 'Thêm từ vựng',
    remove: 'Xóa từ “' + word?.front + '”?',
    preview: deck?.name,
    all: 'Tất cả từ vựng',
    import: 'Nhập từ vựng từ Excel',
  };
  const bad = lines.filter((l) => l.errors.length).length;
  return (
    <main id="directory14" className="bank51 flash55">
      <div className="title">
        <div>
          <h1>Quản lý bộ Flashcard</h1>
          <p>Biên soạn từ vựng, phiên âm và học liệu cho từng bộ thẻ.</p>
        </div>
        <div className="line55">
          <Btn
            label="Nhập Excel"
            icon="upload"
            on={() => open('import', list[0])}
          />
          <Btn
            label="Xuất Excel"
            icon="download"
            disabled={!filtered.length}
            on={() => download()}
          />
          <Btn label="Tạo bộ thẻ" icon="create" solid on={() => open('deck')} />
        </div>
      </div>
      <section className="stats">
        {['Tổng bộ thẻ', 'Tổng từ vựng', 'Đã xuất bản', 'Bản nháp'].map(
          (v, i) => (
            <button
              className="box"
              key={v}
              onClick={() =>
                i === 1 ? open('all') : reset(['', '', 'published', 'draft'][i])
              }
              style={
                {
                  '--bg': ['#dcf8ef', '#e6f1ff', '#f0eaff', '#fff0d9'][i],
                  '--c': ['#008269', '#3168cd', '#7849d6', '#c57204'][i],
                } as CSSProperties
              }
            >
              <div className="ico">
                <Icon n={(['layers', 'cards', 'check', 'edit'] as const)[i]} />
              </div>
              <div>
                <small>{v}</small>
                <b>
                  {busy && !list.length
                    ? '—'
                    : [
                        list.length,
                        list.reduce((n, d) => n + d.words.length, 0),
                        count,
                        list.length - count,
                      ][i]}
                </b>
              </div>
            </button>
          ),
        )}
      </section>
      {!mode && err && <p role="alert">{err}</p>}
      <section className="box directory">
        <div className="tabs">
          <h2>
            Danh sách bộ thẻ <span>{filtered.length}</span>
          </h2>
          <button className="link" onClick={() => reset()}>
            <Icon n="reset" /> Đặt lại bộ lọc
          </button>
        </div>
        <div className="filters142">
          <label className="search">
            <Icon n="search" />
            <input
              maxLength={180}
              placeholder="Tìm tên bộ thẻ hoặc từ vựng…"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                go(0);
              }}
            />
          </label>
          <div className="line55">
            <Dropdown
              icon="cap"
              label="Kỳ thi"
              placeholder="Tất cả kỳ thi"
              options={categories}
              value={category}
              change={(x) => {
                filter(x);
                go(0);
              }}
            />
            <Dropdown
              icon="filter"
              label="Trạng thái"
              placeholder="Tất cả trạng thái"
              options={statuses}
              value={status}
              change={(x) => {
                state(x);
                go(0);
              }}
            />
          </div>
        </div>
        <div className="scroll55">
          <table>
            <thead>
              <tr>
                {[
                  'Bộ Flashcard',
                  'Kỳ thi',
                  'Từ vựng',
                  'Trạng thái',
                  'Cập nhật',
                  'Thao tác',
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.slice(page * 6, page * 6 + 6).map((d) => (
                <tr key={d.id}>
                  <td>
                    <button className="person" onClick={() => open('words', d)}>
                      <img
                        className="cover55"
                        alt=""
                        src={
                          d.cover_id
                            ? media(d.cover_id)
                            : '/home/flashcard.webp'
                        }
                      />
                      <div>
                        {d.name}
                        <small>FC-{d.id.slice(0, 6).toUpperCase()}</small>
                      </div>
                    </button>
                  </td>
                  <td>
                    <span
                      className={
                        'pill55 ' +
                        (d.category === 'TOEIC'
                          ? 'blue'
                          : d.category === 'IELTS'
                            ? ''
                            : 'orange')
                      }
                    >
                      {d.category}
                    </span>
                  </td>
                  <td>
                    <b>{d.words.length}</b> từ
                  </td>
                  <td>
                    <span className={'pill55 ' + (d.published ? '' : 'orange')}>
                      {d.published ? 'Đã xuất bản' : 'Bản nháp'}
                    </span>
                  </td>
                  <td>{new Date(d.updated_at).toLocaleDateString('vi-VN')}</td>
                  <td>
                    <div className="line55 end55">
                      <Btn
                        label="Từ vựng"
                        icon="cards"
                        on={() => open('words', d)}
                      />
                      <Btn
                        label="Chỉnh sửa bộ thẻ"
                        round
                        icon="edit"
                        on={() => open('deck', d)}
                      />
                      <Btn
                        label="Xem trước"
                        round
                        icon="eye"
                        on={() => open(d.words.length ? 'preview' : 'words', d)}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pager">
          {filtered.length ? (
            <>
              {page * 6 + 1}–{Math.min(page * 6 + 6, filtered.length)} /{' '}
              {filtered.length} bộ thẻ
              <div className="line55">
                <Btn
                  label="Trước"
                  icon="prev"
                  disabled={!page}
                  round
                  on={() => go(page - 1)}
                />
                {page + 1} / {Math.ceil(filtered.length / 6)}
                <Btn
                  label="Sau"
                  icon="next"
                  round
                  disabled={page * 6 + 6 >= filtered.length}
                  on={() => go(page + 1)}
                />
              </div>
            </>
          ) : busy ? (
            'Đang tải…'
          ) : list.length ? (
            'Không tìm thấy bộ thẻ.'
          ) : (
            'Chưa có bộ thẻ Admin. Chọn “Tạo bộ thẻ” để bắt đầu.'
          )}
        </div>
      </section>
      <dialog
        ref={dialog}
        id="fc55"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) open();
        }}
      >
        <div className="line55 apart55">
          <h2>{mode && titles[mode]}</h2>
          <Btn
            round
            icon="close"
            label="Đóng"
            disabled={busy}
            on={() => open()}
          />
        </div>
        <fieldset disabled={busy} key={mode}>
          {mode === 'all' &&
            (list.length ? (
              list.map((d) => (
                <section key={d.id}>
                  <h3>{d.name}</h3>
                  {words(d)}
                </section>
              ))
            ) : (
              <p>Chưa có từ vựng.</p>
            ))}
          {mode === 'words' && deck && (
            <>
              <div className="line55 apart55 soft55">
                <b>{deck.words.length} từ vựng</b>
                <div className="line55">
                  <Btn
                    label="Nhập Excel"
                    icon="upload"
                    on={() => open('import', deck)}
                  />
                  <Btn
                    label="Xuất Excel"
                    icon="download"
                    disabled={!deck.words.length}
                    on={() => download(deck)}
                  />
                  <Btn
                    label="Thêm từ"
                    icon="create"
                    solid
                    on={() => open('word', deck)}
                  />
                </div>
              </div>
              {deck.words.length ? (
                words(deck)
              ) : (
                <p>Thêm từ đầu tiên hoặc nhập từ Excel.</p>
              )}
            </>
          )}
          {mode === 'remove' && (
            <>
              <p>Bộ thẻ trống sẽ chuyển về bản nháp.</p>
              <div className="line55 end55">
                <button onClick={() => open('words', deck)}>Hủy</button>
                <Btn
                  label="Xóa từ"
                  icon="del"
                  solid
                  on={() => run(() => mutate({ action: 'remove', id: wordId }))}
                />
              </div>
            </>
          )}
          {(mode === 'deck' || mode === 'word') && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save(new FormData(e.currentTarget));
              }}
            >
              {mode === 'deck' ? (
                <>
                  <label>
                    Tên bộ thẻ
                    <input
                      required
                      name="name"
                      maxLength={150}
                      defaultValue={deck?.name}
                    />
                  </label>
                  <div className="grid55">
                    <div>
                      Kỳ thi
                      <Dropdown
                        icon="cap"
                        label="Kỳ thi"
                        options={categories}
                        value={kind}
                        change={categoryOf}
                      />
                    </div>
                    <div>
                      Trạng thái
                      <Dropdown
                        icon="filter"
                        label="Trạng thái"
                        options={statuses}
                        value={published}
                        change={publish}
                      />
                    </div>
                  </div>
                  <Upload value={image} change={picture} />
                </>
              ) : (
                <>
                  <div className="grid55">
                    <label>
                      Từ tiếng Anh
                      <input
                        name="front"
                        required
                        maxLength={180}
                        defaultValue={word?.front}
                      />
                    </label>
                    <label>
                      Phiên âm IPA
                      <input
                        required
                        name="phonetic"
                        maxLength={150}
                        defaultValue={word?.phonetic}
                      />
                    </label>
                    <label>
                      Nghĩa tiếng Việt
                      <input
                        required
                        name="back"
                        maxLength={500}
                        defaultValue={word?.back}
                      />
                    </label>
                    <div>
                      Loại từ
                      <Dropdown
                        label="Loại từ"
                        icon="book"
                        options={Object.fromEntries(
                          [...parts, part].map((x) => [x, x]),
                        )}
                        value={part}
                        change={pos}
                      />
                    </div>
                  </div>
                  <label>
                    Ví dụ
                    <textarea
                      name="example"
                      rows={2}
                      maxLength={2000}
                      defaultValue={word?.example}
                    />
                  </label>
                  <div className="grid55">
                    <Upload value={image} change={picture} />
                    <Upload audio value={audio} change={sound} />
                  </div>
                </>
              )}
              <div className="line55 end55">
                <button
                  type="button"
                  className="btn white"
                  onClick={() =>
                    mode === 'deck' ? open() : open('words', deck)
                  }
                >
                  Hủy
                </button>
                <button className="btn solid">
                  <Icon n="check" />{' '}
                  {mode === 'deck' ? 'Lưu bộ thẻ' : 'Lưu từ vựng'}
                </button>
              </div>
            </form>
          )}
          {mode === 'preview' && card && deck && (
            <>
              <div className="soft55 preview55">
                {card.image_id && <img src={media(card.image_id)} alt="" />}
                <h1>{back ? card.back : card.front}</h1>
                <p>
                  {back ? card.example : card.phonetic} · {card.part_of_speech}
                </p>
                <div className="line55">
                  <Btn label="Nghe" icon="headset" on={() => listen(card)} />
                  <Btn
                    label="Lật thẻ"
                    icon="reset"
                    solid
                    on={() => flip(!back)}
                  />
                </div>
              </div>
              <div className="line55 apart55">
                <Btn
                  round
                  label="Trước"
                  icon="prev"
                  on={() => {
                    stop();
                    jump((index + deck.words.length - 1) % deck.words.length);
                    flip(false);
                  }}
                />
                {index + 1} / {deck.words.length}
                <Btn
                  round
                  label="Sau"
                  icon="next"
                  on={() => {
                    stop();
                    jump((index + 1) % deck.words.length);
                    flip(false);
                  }}
                />
              </div>
            </>
          )}
          {mode === 'import' && (
            <>
              <p>
                Nhập văn bản vào một bộ thẻ. Thêm ảnh và audio riêng khi chỉnh
                sửa từ.
              </p>
              {list.length > 0 && (
                <Dropdown
                  label="Bộ thẻ"
                  icon="book"
                  value={id}
                  change={(x) =>
                    open(
                      'import',
                      list.find((d) => d.id === x),
                    )
                  }
                  options={Object.fromEntries(
                    list.map((d) => [d.id, d.name + ' · ' + d.id.slice(0, 6)]),
                  )}
                />
              )}
              <Btn
                label="Tải mẫu Excel"
                icon="download"
                on={() => download(undefined, true)}
              />
              {deck ? (
                <label className="upload55">
                  <Icon n="upload" />
                  {file?.name || 'Chọn tệp .xlsx · Tối đa 2 MB, 1.000 từ'}
                  <input
                    type="file"
                    accept=".xlsx"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) sheet(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              ) : (
                <Btn label="Tạo bộ thẻ" icon="create" on={() => open('deck')} />
              )}
              {!!lines.length && (
                <>
                  <b>
                    {lines.length - bad} hợp lệ · {bad} lỗi
                  </b>
                  <div className="rows55">
                    {lines.map((l) => (
                      <div className="vocab55" key={l.line}>
                        <div>
                          Dòng {l.line} · {l.values[0]} {l.values[1]}
                        </div>
                        <div>
                          {l.values[2]}
                          <small>
                            {l.values[3]} · {l.values[4]}
                          </small>
                        </div>
                        <div
                          className={
                            'pill55 ' + (l.errors.length ? 'orange' : '')
                          }
                        >
                          {l.errors.join(', ') || 'Hợp lệ'}
                        </div>
                      </div>
                    ))}
                  </div>
                  {!bad && file && (
                    <Btn
                      label="Xác nhận nhập"
                      icon="check"
                      solid
                      on={() => sheet(file, true)}
                    />
                  )}
                </>
              )}
            </>
          )}
        </fieldset>
        {busy && <p>Đang xử lý…</p>}
        {err && <p role="alert">{err}</p>}
      </dialog>
    </main>
  );
}
