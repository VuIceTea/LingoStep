'use client';
import { useEffect, useRef, useState } from 'react';
import { Header } from '../../home/header';
import { Footer } from '../../home/footer';
import { Panel } from '../../home/panel';
import { policies } from '../../home/policies';
import { StudentDialog } from '../../student/dialog';
import type { Account } from '../../student/client';
import '../../student/student.css';
import '../../courses/courses.css';

import { loadAccount, request } from '../../student/client';

import { Mark } from '../../courses/catalog';
import BrowserPush from './browser-push';
import '../../my-courses/my.css';
import './preferences.css';
const keys = [
  'flashcards',
  'enrollment',
  'lessons',
  'tests',
  'credentials',
] as const;
type Channel = 'inApp' | 'browser';
type Settings = {
  timeZone: string;
  reminderTime: string;
  streakWarning: boolean;
  streakTime: string;
  channels: Record<(typeof keys)[number], Record<Channel, boolean>>;
};
const entries: [string, string, number][] = [
  ['Nhắc ôn Flashcard', 'Nhắc học hằng ngày và cảnh báo giữ chuỗi.', 0],
  ['Ghi danh khóa học', 'Xác nhận ghi danh thành công.', 2],
  ['Bài học mới', 'Nội dung mới trong khóa học của bạn.', 2],
  ['Kết quả luyện thi', 'Bài đã nộp và kết quả chấm thi.', 3],
  ['Chứng chỉ', 'Chứng chỉ được cấp hoặc thu hồi.', 1],
];

const icons = [
  [
    '#6545cd',
    '#ede7ff',
    'M8 5h13v16H8zM5 17H3V2h12M11 10h7m-7 5h4',
    'Ôn Flashcard',
    '14',
  ],
  [
    '#a85a05',
    '#ffedc2',
    'M19 9a7 7 0 1 1-14 0 7 7 0 0 1 14 0M7 14l-1 8 6-3 6 3-1-8M9 9l2 2 4-4',
    'Xem chứng chỉ',
    '18',
  ],
  [
    '#007c63',
    '#c5f1e2',
    'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5Q16 3 12 6v14',
    'Khóa học của tôi',
    '17',
  ],
  [
    '#2563ba',
    '#e0edff',
    'M4 21V4h5m6 0h5v17H4M9 2h6v5H9zM8 14l3 3 5-6',
    'Xem lịch sử làm bài',
    '13',
  ],
];

const clock = 'M12 3a9 9 0 1 0 .01 0M12 7v5l3 2';
function Glyph({ index }: { index: number }) {
  const [color, background, path] = icons[index];
  return (
    <span className="glyph" style={{ color, background }}>
      <Mark d={path} />
    </span>
  );
}
const zones: Record<string, string> = {
  'Asia/Ho_Chi_Minh': '(GMT+07:00) Việt Nam',
  'Asia/Singapore': '(GMT+08:00) Singapore',
  'Asia/Tokyo': '(GMT+09:00) Nhật Bản',
  UTC: '(GMT+00:00) UTC',
};
function Form({ initial }: { initial: Settings }) {
  const [saved, setSaved] = useState(initial),
    [draft, setDraft] = useState(initial),
    [busy, setBusy] = useState(false),
    [msg, notify] = useState('');
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const remind =
    draft.channels.flashcards.inApp || draft.channels.flashcards.browser;
  function change(patch: Partial<Settings>) {
    notify('');
    setDraft({ ...draft, ...patch });
  }
  async function save() {
    if (!dirty || busy) return;
    setBusy(true);
    try {
      const { channels, timeZone, reminderTime, streakWarning, streakTime } = draft;
      const result = await request<Settings>(
        'notifications/settings',
        'PATCH',
        { channels, timeZone, reminderTime, streakWarning, streakTime },
      );
      setSaved(result);
      setDraft(result);
      notify('✓ Đã lưu thay đổi');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Không thể lưu cài đặt.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div id="cfg">
        <section>
          <article>
            <h2>Loại thông báo</h2>
            <p>Chọn nội dung và nơi bạn muốn nhận thông báo.</p>
            <div className="line22 labels">
              <span>Nội dung</span>
              <span>LingoStep</span>
              <span>Trình duyệt</span>
            </div>
            <div>
              {keys.map((key, i) => {
                const [name, desc, icon] = entries[i];
                const item = draft.channels[key];
                return (
                  <div key={key} className="line22">
                    <div className="row22">
                      <Glyph index={icon} />
                      <div>
                        <strong>{name}</strong>
                        <p>{desc}</p>
                      </div>
                    </div>
                    {(['inApp', 'browser'] as const).map((ch) => (
                      <button
                        type="button"
                        key={ch}
                        role="switch"
                        className="sw22"
                        aria-label={
                          name +
                          ' · ' +
                          (ch === 'inApp' ? 'LingoStep' : 'Trình duyệt')
                        }
                        aria-checked={item[ch]}
                        disabled={busy}
                        onClick={() =>
                          change({
                            channels: {
                              ...draft.channels,
                              [key]: { ...item, [ch]: !item[ch] },
                            },
                          })
                        }
                      />
                    ))}
                  </div>
                );
              })}
            </div>
          </article>
          <article>
            <div className="row22">
              <span
                className="glyph"
                style={{ background: '#dbf8ee', color: '#008364' }}
              >
                <Mark d={clock} />
              </span>
              <div>
                <h2>Giờ nhắc ôn Flashcard</h2>
                <p>Nhắc khi bạn còn thẻ và chưa đạt mục tiêu trong ngày.</p>
              </div>
            </div>
            <fieldset disabled={!remind || busy}>
              <label>
                Giờ nhắc
                <span className="field">
                  <Mark d={clock} />
                  <input
                    type="time"
                    required
                    value={draft.reminderTime}
                    onChange={(e) => change({ reminderTime: e.target.value })}
                  />
                </span>
              </label>
              <label>
                Múi giờ
                <span className="field">
                  <Mark d="M12 3a9 9 0 1 0 .01 0M3 12h18M12 3q-8 9 0 18q8-9 0-18" />
                  <select
                    value={draft.timeZone}
                    onChange={(e) => change({ timeZone: e.target.value })}
                  >
                    {[
                      ...new Set([
                        ...Object.keys(zones),
                        initial.timeZone,
                        ...Intl.supportedValuesOf('timeZone'),
                      ]),
                    ].map((z) => (
                      <option key={z} value={z}>
                        {zones[z] || z}
                      </option>
                    ))}
                  </select>
                </span>
              </label>
            </fieldset>
            <div className="row22" style={{marginTop:24,justifyContent:'space-between'}}>
              <div>
                <h2>Nhắc giữ chuỗi học</h2>
                <p>Chỉ cảnh báo khi bạn đạt mục tiêu hôm qua và hôm nay vẫn còn thiếu thẻ.</p>
              </div>
              <button className="sw22" type="button" role="switch" aria-label="Nhắc giữ chuỗi học"
                aria-checked={remind && draft.streakWarning} disabled={!remind || busy}
                onClick={()=>change({streakWarning:!draft.streakWarning})}/>
            </div>
            <fieldset disabled={!remind || busy || !draft.streakWarning}>
              <label>Giờ cảnh báo
                <span className="field">
                  <Mark d={clock}/>
                  <input type="time" required min="18:00" max="23:59" value={draft.streakTime}
                    onChange={e=>change({streakTime:e.target.value})}/>
                </span>
              </label>
              <p>Từ 18:00 đến 23:59 theo giờ Việt Nam. Chuỗi được tính lại lúc 0 giờ.</p>
            </fieldset>
            <a href="/flashcards/goal">Xem mục tiêu Flashcard →</a>
          </article>
        </section>
        <aside>
          <BrowserPush />
          <article className="sample">
            <h2>Xem trước thông báo</h2>
            <div id="mini22">
              <div className="mini">
                <img src="/icon.svg" alt="" />
                <div style={{ flex: 1 }}>
                  <small>
                    <b>LingoStep</b>Bây giờ
                  </small>
                  <strong>
                    {remind ? 'Đến giờ học Flashcard' : 'Thông báo mẫu'}
                  </strong>
                  <p>
                    {remind
                      ? 'Bạn còn 12 thẻ để đạt mục tiêu hôm nay.'
                      : 'Bạn đã tắt nhắc ôn Flashcard.'}
                  </p>
                </div>
              </div>
            </div>
            <p>
              {remind
                ? 'Giờ nhắc · ' + draft.reminderTime + ' hằng ngày' + (draft.streakWarning ? ' · Giữ chuỗi lúc ' + draft.streakTime + ' (VN)' : '')
                : 'Bật nhắc ôn để tùy chỉnh lịch.'}
            </p>
          </article>
          <div className="tips">
            ⓘ　Bật hoặc tắt trên thiết bị này có hiệu lực ngay. Các lựa chọn
            theo loại tin áp dụng cho tài khoản sau khi lưu.
          </div>
        </aside>
      </div>
      <div id="save22">
        <output>{msg || (dirty ? 'Bạn có thay đổi chưa lưu.' : '')}</output>
        <button
          type="button"
          disabled={busy || !dirty}
          onClick={() => {
            setDraft(saved);
            notify('');
          }}
        >
          Hủy thay đổi
        </button>
        <button id="apply22" disabled={busy}>
          <Mark d="M4 12l5 5L20 6" />
          {busy ? 'Đang lưu…' : 'Lưu thay đổi'}
        </button>
      </div>
    </form>
  );
}
export default function Preferences() {
  const [user, setUser] = useState<Account | null>(null),
    [panel, setPanel] = useState(''),
    [settings, setSettings] = useState<Settings>(),
    [error, warn] = useState('');
  const elapsed = useRef(0);
  useEffect(() => {
    let live = true;
    async function load() {
      const account = await loadAccount();
      if (!live) return;
      if (!account) {
        location.replace('/login');
        return;
      }
      setUser(account);
      if (!account.roles.includes('student'))
        throw Error('Trang này dành cho học viên.');
      const result = await request<Settings>('notifications/settings');
      if (!result.channels)
        throw Error('Máy chủ chưa hỗ trợ cài đặt theo kênh.');
      if (live) setSettings(result);
    }
    load().catch((e) => {
      if (live) warn(e.message);
    });
    return () => {
      live = false;
    };
  }, []);
  const student = !!user?.roles.includes('student');
  function open(n: string) {
    if (['login', 'register', 'settings'].includes(n)) location.assign('/' + n);
    else setPanel(n);
  }

  return (
    <div id={student ? 'student' : undefined}>
      <Header open={open} user={user} settings={student} />
      <main className="wrap mine17 pref22" id="catalog">
        <a href="/">Trang chủ</a>　›　<a href="/notifications">Thông báo</a>
        　›　Cài đặt
        <div className="hero6">
          <h1>
            Cài đặt <em>thông báo</em>
          </h1>
          Chọn cách nhận tin và đặt lịch nhắc ôn tập phù hợp với bạn.
          <br />
          <a href="/notifications">← Thông báo của tôi</a>
        </div>
        {settings ? (
          <Form initial={settings} />
        ) : (
          <div className="empty17">
            {error || 'Đang tải cài đặt…'}{' '}
            {error && (
              <button className="green6" onClick={() => location.reload()}>
                Thử lại
              </button>
            )}
          </div>
        )}
      </main>
      <Footer student={student} open={open} />
      {panel &&
        (student && user && !Object.hasOwn(policies, panel) ? (
          <StudentDialog
            key={panel}
            name={panel}
            open={open}
            refresh={async () => {}}
            account={user}
            elapsed={elapsed}
          />
        ) : (
          <Panel name={panel} open={open} signedIn={!!user} />
        ))}
    </div>
  );
}
