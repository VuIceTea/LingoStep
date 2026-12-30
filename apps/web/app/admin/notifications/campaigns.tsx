'use client';
import { useState, useRef, useEffect, type CSSProperties } from 'react';
import { Icon, type SymbolName } from '../icons';
import { Dropdown } from '../question-bank/dropdown';
import '../users/accounts.css';
import '../question-bank/bank.css';
import './campaigns.css';
const path = '/api/auth/admin-notifications';
const topics = {
  lessons: 'Khóa học',
  tests: 'Luyện thi',
  flashcards: 'Flashcard',
  system: 'Hệ thống',
  credentials: 'Chứng chỉ',
};
const symbols = {
  lessons: 'book',
  tests: 'test',
  flashcards: 'cards',
  system: 'bell',
  credentials: 'award',
} as const;
const states = {
  draft: 'Bản nháp',
  scheduled: 'Đã lên lịch',
  sent: 'Đã gửi',
  partial: 'Gửi một phần',
  cancelled: 'Đã hủy lịch',
  failed: 'Gửi thất bại',
  sending: 'Đang gửi',
};
const channels = { in_app: 'Trong ứng dụng', web_push: 'Push trình duyệt' };
type Draft = {
  id?: string;
  revision?: number;
  title: string;
  body: string;
  topic: keyof typeof topics;
  audience: string;
  in_app: boolean;
  web_push: boolean;
};
type Stats = {
  ok: number;
  waiting: number;
  app: number;
  push: number;
  read: number;
  muted: number;
  no_device: number;
  push_failed: number;
};
type Row = Draft & {
  id: string;
  status: keyof typeof states;
  scheduled_at: string | null;
  sent_at: string | null;
  recipients: number;
  audience_name: string;
  stats: Stats;
};
type Data = {
  rows: Row[];
  groups: { key: string; name: string; size: number }[];
  webReady: boolean;
};
type Mode = 'edit' | 'confirm' | 'detail' | 'cancel' | 'report';
const blank: Draft = {
  title: '',
  body: '',
  topic: 'lessons',
  audience: 'all',
  in_app: true,
  web_push: false,
};
const fmt = (n: number) => n.toLocaleString('vi-VN');
const time = (d: string) =>
  new Date(d).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
const local = (t: number) =>
  new Date(t + 7 * 3600000).toISOString().slice(0, 16);
const ch = (r: Draft) =>
  r.in_app
    ? r.web_push
      ? 'Ứng dụng + Push'
      : channels.in_app
    : r.web_push
      ? channels.web_push
      : 'Chưa chọn';
function Button({
  label,
  n,
  on,
  theme = 'white',
  disabled = false,
}: {
  label: string;
  n: SymbolName;
  on: () => void;
  theme?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={theme.startsWith('round') ? theme : 'btn ' + theme}
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={on}
    >
      <Icon n={n} />
      {!theme.startsWith('round') && label}
    </button>
  );
}
function Bubble({ r }: { r: Draft }) {
  return (
    <div className="bubble57">
      <div className="line57 apart57">
        <b>
          <Icon n="bell" /> LingoStep
        </b>
        <small>{topics[r.topic]}</small>
      </div>
      <strong>{r.title || 'Tiêu đề thông báo'}</strong>
      <p>{r.body || 'Nội dung sẽ hiển thị ở đây khi bạn soạn thông báo.'}</p>
    </div>
  );
}
function Pair({ name, value }: { name: string; value: string | number }) {
  return (
    <div className="key57">
      <span>{name}</span>
      <b>{typeof value === 'number' ? fmt(value) : value}</b>
    </div>
  );
}
function Info({ r, name, size }: { r: Draft; name: string; size: number }) {
  return (
    <>
      <Pair name="Nhóm nhận" value={name} />
      <Pair name="Số người nhận" value={fmt(size) + ' học viên'} />
      <Pair name="Kênh gửi" value={ch(r)} />
    </>
  );
}
function Pill({ r }: { r: Row }) {
  return <span className={'pill57 ' + r.status}>{states[r.status]}</span>;
}
function Report({
  rows,
  one,
  open,
}: {
  rows: Row[];
  one?: Row;
  open: (r: Row) => void;
}) {
  const list = one ? [one] : rows.filter((r) => r.sent_at);
  const total = list.reduce((n, r) => n + r.recipients, 0);
  const sum = (k: keyof Stats) => list.reduce((n, r) => n + r.stats[k], 0);
  const rate = total ? ((100 * sum('ok')) / total).toFixed(1) : '0';
  return (
    <div className="grid57">
      <div>
        {one ? (
          <>
            <Bubble r={one} />
            <Info r={one} name={one.audience_name} size={total} />
            <Pair name="Thời gian gửi" value={time(one.sent_at!)} />
          </>
        ) : (
          <>
            <h3>Tất cả thông báo đã xử lý</h3>
            <p>
              {list.length} thông báo · {fmt(total)} lượt người nhận
            </p>
            {list.map((r) => (
              <button
                key={r.id}
                className="report57 line57 apart57"
                onClick={() => open(r)}
              >
                <b>{r.title}</b>
                <Pill r={r} />
              </button>
            ))}
          </>
        )}
      </div>
      <div className="right57">
        <h3>Tỷ lệ gửi thành công</h3>
        <div
          className="ring57"
          style={{
            background:
              'conic-gradient(#009674 ' +
              rate +
              '%,#ffbb50 0 ' +
              (total ? (100 * (sum('ok') + sum('waiting'))) / total : 0) +
              '%,' +
              (total ? '#f98e8e' : '#dce7e4') +
              ' 0)',
          }}
        >
          <div>
            <b>{total ? rate + '%' : '—'}</b>
            <small>Thành công</small>
          </div>
        </div>
        <Pair name="Tổng lượt nhận" value={total} />
        <Pair name="Gửi thành công" value={sum('ok')} />
        <Pair name="Đang chờ" value={sum('waiting')} />
        <Pair
          name="Không gửi được"
          value={total - sum('ok') - sum('waiting')}
        />
        <Pair name="Trong ứng dụng" value={sum('app')} />
        <Pair name="Đã đọc trong ứng dụng" value={sum('read')} />
        <Pair name="Push được dịch vụ tiếp nhận" value={sum('push')} />
        <small>
          Mỗi học viên được tính một lần cho mỗi thông báo khi có ít nhất một
          kênh thành công. Push được tiếp nhận chưa có nghĩa là đã đọc.
        </small>
        {sum('muted') + sum('no_device') + sum('push_failed') > 0 && (
          <div className="note57">
            Tắt kênh nhận: {sum('muted')} · Không có thiết bị Push:{' '}
            {sum('no_device')} · Push lỗi hoặc bị hủy: {sum('push_failed')}
          </div>
        )}
      </div>
    </div>
  );
}
export default function Campaigns() {
  const [data, set] = useState<Data>(),
    [query, type] = useState(''),
    [status, filter] = useState(''),
    [group, choose] = useState(''),
    [channel, pick] = useState(''),
    [pg, go] = useState(0),
    [mode, view] = useState<Mode>(),
    [id, target] = useState<string>(),
    [d, edit] = useState<Draft>(blank),
    [later, schedule] = useState(false),
    [date, when] = useState(''),
    [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [problem, warn] = useState(''),
    [revision, reload] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const ac = new AbortController();
    async function fetchData() {
      try {
        const r = await fetch(path, { cache: 'no-store', signal: ac.signal });
        if (!r.ok) throw Error();
        const json = await r.json();
        if (!ac.signal.aborted) {
          set(json);
          fail('');
        }
      } catch {
        if (!ac.signal.aborted)
          fail('Không tải được thông báo. Kiểm tra kết nối và quyền quản trị.');
      }
    }
    void fetchData();
    const timer = setInterval(() => {
      if (!document.hidden) void fetchData();
    }, 15000);
    return () => {
      clearInterval(timer);
      ac.abort();
    };
  }, [revision]);
  useEffect(() => {
    const el = dialog.current!;
    if (mode) {
      el.showModal();
      el.scrollTop = 0;
    } else el.close();
  }, [mode, id]);
  const rows = data?.rows ?? [],
    current = rows.find((x) => x.id === id);
  const groups = Object.fromEntries(
    (data?.groups ?? []).map((g) => [g.key, g.name]),
  );
  const audience = data?.groups.find((g) => g.key === d.audience);
  const filtered = rows.filter(
    (r) =>
      (!group || group === r.audience) &&
      (!status || status === r.status) &&
      (!channel || r[channel as keyof typeof channels]) &&
      (r.title + ' ' + r.body)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const page = Math.min(pg, Math.max(0, Math.ceil(filtered.length / 6) - 1));
  const total = (s: string) =>
    s ? rows.filter((r) => r.status === s).length : rows.length;
  function reset(s = '') {
    type('');
    filter(s);
    pick('');
    choose('');
    go(0);
  }
  function open(m?: Mode, r?: Row) {
    view(m);
    target(r?.id);
    warn('');
  }
  function compose(r?: Row, copy = false) {
    open('edit', copy ? undefined : r);
    edit(
      r
        ? {
            title: r.title,
            body: r.body,
            topic: r.topic,
            audience: r.audience,
            in_app: r.in_app,
            web_push: r.web_push,
            ...(!copy && { id: r.id, revision: r.revision }),
          }
        : blank,
    );
    schedule(!copy && r?.status === 'scheduled');
    when(
      local(
        !copy && r?.status === 'scheduled'
          ? Date.parse(r.scheduled_at!)
          : Date.now() + 3600000,
      ),
    );
  }
  const at = Date.parse(date + ':00+07:00');
  function confirm() {
    if (!d.title.trim() || !d.body.trim() || (!d.in_app && !d.web_push))
      return warn('Nhập tiêu đề, nội dung và chọn ít nhất một kênh gửi.');
    if (!audience?.size) return warn('Chọn nhóm có học viên đang hoạt động.');
    if (d.web_push && !data?.webReady)
      return warn('Push chưa được cấu hình. Hãy bỏ chọn Push.');
    if (later && !(at > Date.now()))
      return warn('Chọn thời gian gửi trong tương lai.');
    warn('');
    view('confirm');
  }
  async function save(action: string) {
    if (busy) return;
    if (action === 'draft' && !d.title.trim())
      return warn('Nhập tiêu đề để lưu nháp.');
    wait(true);
    warn('');
    try {
      const body =
        action === 'cancel'
          ? { action, id, revision: current?.revision }
          : {
              ...d,
              action,
              ...(action === 'schedule'
                ? { scheduled_at: new Date(at).toISOString() }
                : {}),
            };
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        if (res.status === 409) reload((v) => v + 1);
        throw Error(
          res.status === 409
            ? 'Thông báo đã thay đổi hoặc đã gửi. Hãy mở lại từ danh sách.'
            : res.status === 400
              ? 'Kiểm tra nội dung, nhóm nhận và thời gian gửi.'
              : 'Chưa xác nhận được kết quả. Kiểm tra danh sách trước khi gửi lại.',
        );
      }
      const saved = await res.json();
      reset();
      target(saved.id);
      view('detail');
      reload((v) => v + 1);
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const info = (
    <Info
      r={d}
      name={audience?.name ?? 'Chọn nhóm khác'}
      size={audience?.size ?? 0}
    />
  );
  const titles = {
    edit: id ? 'Chỉnh sửa thông báo' : 'Soạn thông báo',
    confirm: later ? 'Xác nhận lịch gửi' : 'Xác nhận gửi thông báo',
    detail: 'Chi tiết thông báo',
    cancel: 'Hủy lịch gửi?',
    report: 'Thống kê gửi',
  };
  return (
    <main id="directory14" className="bank51 campaign57">
      <div className="title">
        <div>
          <h1>Quản lý thông báo</h1>
          <p>
            Soạn thông báo, lên lịch gửi và theo dõi kết quả theo nhóm học viên.
          </p>
        </div>
        <div className="line57">
          <Button label="Thống kê gửi" n="chart" on={() => open('report')} />
          <Button
            label="Soạn thông báo"
            n="edit"
            theme="solid"
            disabled={!data}
            on={() => compose()}
          />
        </div>
      </div>
      <section className="stats">
        {['Tổng thông báo', 'Đã gửi', 'Đã lên lịch', 'Bản nháp'].map((v, i) => {
          const s = ['', 'sent', 'scheduled', 'draft'][i];
          return (
            <button
              key={v}
              className="box"
              onClick={() => reset(s)}
              style={
                {
                  '--bg': ['#dcf8ef', '#e6f1ff', '#f0eaff', '#fff0d9'][i],
                  '--c': ['#008269', '#3168cd', '#7849d6', '#c57204'][i],
                } as CSSProperties
              }
            >
              <div className="ico">
                <Icon n={(['bell', 'send', 'cal', 'edit'] as const)[i]} />
              </div>
              <div>
                <small>{v}</small>
                <b>{data ? total(s) : '—'}</b>
              </div>
            </button>
          );
        })}
      </section>
      {error && (
        <p role="alert">
          {error}{' '}
          <button className="link" onClick={() => reload((v) => v + 1)}>
            Thử lại
          </button>
        </p>
      )}
      <section className="box directory">
        <div className="tabs">
          <h2>
            Danh sách thông báo <span>{filtered.length}</span>
          </h2>
          <button className="link" onClick={() => reset()}>
            <Icon n="reset" />
            Đặt lại bộ lọc
          </button>
        </div>
        <div className="filters142">
          <label className="search">
            <Icon n="search" />
            <input
              placeholder="Tìm tiêu đề hoặc nội dung thông báo…"
              value={query}
              onChange={(e) => {
                type(e.target.value);
                go(0);
              }}
            />
          </label>
          <div className="line57">
            <Dropdown
              label="Nhóm nhận"
              placeholder="Nhóm nhận"
              options={{
                ...Object.fromEntries(
                  rows.map((r) => [r.audience, r.audience_name]),
                ),
                ...groups,
              }}
              icon="cap"
              value={group}
              change={(x) => {
                choose(x);
                go(0);
              }}
            />
            <Dropdown
              label="Kênh gửi"
              placeholder="Kênh gửi"
              options={channels}
              icon="book"
              value={channel}
              change={(x) => {
                pick(x);
                go(0);
              }}
            />
            <Dropdown
              label="Trạng thái"
              placeholder="Trạng thái"
              icon="filter"
              options={states}
              value={status}
              change={(x) => {
                filter(x);
                go(0);
              }}
            />
          </div>
        </div>
        <div className="scroll57">
          <table>
            <thead>
              <tr>
                {[
                  'Thông báo',
                  'Nhóm nhận',
                  'Thời gian (GMT+7)',
                  'Trạng thái',
                  'Gửi thành công',
                  'Thao tác',
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.slice(page * 6, page * 6 + 6).map((r) => {
                const stamp = r.sent_at || r.scheduled_at;
                return (
                  <tr key={r.id}>
                    <td>
                      <button
                        className="person"
                        onClick={() => open('detail', r)}
                      >
                        <span
                          className={
                            'face t' +
                            ((Object.keys(topics).indexOf(r.topic) + 1) % 6)
                          }
                        >
                          <Icon n={symbols[r.topic]} />
                        </span>
                        <div>
                          {r.title}
                          <small>{ch(r)}</small>
                        </div>
                      </button>
                    </td>
                    <td>
                      {r.audience_name}
                      <small>
                        {fmt(
                          r.sent_at
                            ? r.recipients
                            : (data?.groups.find((g) => g.key === r.audience)
                                ?.size ?? 0),
                        )}{' '}
                        học viên
                      </small>
                    </td>
                    <td>
                      {stamp ? (
                        <>
                          {time(stamp).slice(0, 5)}
                          <small>{time(stamp).slice(6)}</small>
                        </>
                      ) : (
                        'Chưa đặt lịch'
                      )}
                    </td>
                    <td>
                      <Pill r={r} />
                    </td>
                    <td>
                      {r.sent_at ? (
                        <button
                          className="metric57"
                          onClick={() => open('report', r)}
                        >
                          {fmt(r.stats.ok)} / {fmt(r.recipients)}
                          <span>
                            <i
                              style={{
                                width:
                                  (100 * r.stats.ok) / (r.recipients || 1) +
                                  '%',
                              }}
                            />
                          </span>
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <div className="actions57">
                        <Button
                          theme="round"
                          label="Xem chi tiết"
                          n="eye"
                          on={() => open('detail', r)}
                        />
                        {r.sent_at ? (
                          <Button
                            theme="round"
                            label="Thống kê gửi"
                            n="chart"
                            on={() => open('report', r)}
                          />
                        ) : (
                          <Button
                            theme="round"
                            label="Chỉnh sửa"
                            n="edit"
                            on={() => compose(r)}
                          />
                        )}
                        {r.status === 'scheduled' ? (
                          <Button
                            theme="round danger57"
                            label="Hủy lịch"
                            n="close"
                            on={() => open('cancel', r)}
                          />
                        ) : (
                          <Button
                            theme="round"
                            label="Tạo bản sao"
                            n="layers"
                            on={() => compose(r, true)}
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="pager">
          {filtered.length ? (
            <>
              {page * 6 + 1}–{Math.min(page * 6 + 6, filtered.length)} /{' '}
              {filtered.length} thông báo
              <div className="line57">
                <Button
                  label="Trang trước"
                  theme="round"
                  disabled={!page}
                  n="prev"
                  on={() => go(page - 1)}
                />
                {page + 1} / {Math.ceil(filtered.length / 6)}
                <Button
                  label="Trang sau"
                  theme="round"
                  disabled={(page + 1) * 6 >= filtered.length}
                  n="next"
                  on={() => go(page + 1)}
                />
              </div>
            </>
          ) : !data && !error ? (
            'Đang tải…'
          ) : (
            'Chưa có thông báo phù hợp.'
          )}
        </div>
      </section>
      <dialog
        ref={dialog}
        id="dialog57"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) open();
        }}
      >
        <div className="line57 apart57">
          <h2>{mode && titles[mode]}</h2>
          <Button
            label="Đóng"
            n="close"
            theme="round"
            disabled={busy}
            on={() => open()}
          />
        </div>
        <fieldset disabled={busy}>
          {mode === 'edit' && (
            <>
              <div className="grid57">
                <div>
                  <b>Chủ đề</b>
                  <Dropdown
                    label="Chủ đề"
                    options={topics}
                    icon="book"
                    value={d.topic}
                    change={(x) => edit({ ...d, topic: x as Draft['topic'] })}
                  />
                  <label>
                    <div className="line57 apart57">
                      Tiêu đề<small>{d.title.length}/120</small>
                    </div>
                    <input
                      maxLength={120}
                      value={d.title}
                      placeholder="Nhập tiêu đề ngắn gọn"
                      onChange={(e) => edit({ ...d, title: e.target.value })}
                    />
                  </label>
                  <label>
                    Nội dung
                    <textarea
                      rows={4}
                      maxLength={1500}
                      placeholder="Viết nội dung gửi đến học viên…"
                      value={d.body}
                      onChange={(e) => edit({ ...d, body: e.target.value })}
                    />
                  </label>
                  <b>Nhóm học viên</b>
                  <Dropdown
                    label="Nhóm học viên"
                    options={groups}
                    icon="cap"
                    value={d.audience}
                    change={(x) => edit({ ...d, audience: x })}
                  />
                  <b>Kênh gửi</b>
                  <div className="row57">
                    {(['in_app', 'web_push'] as const).map((k) => (
                      <button
                        className="choice57"
                        key={k}
                        aria-pressed={d[k]}
                        onClick={() => edit({ ...d, [k]: !d[k] })}
                      >
                        <Icon n={k === 'in_app' ? 'bell' : 'screen'} />
                        {channels[k]}
                        {d[k] ? ' ✓' : ''}
                      </button>
                    ))}
                  </div>
                  {!data?.webReady && (
                    <small>Push trình duyệt chưa được cấu hình.</small>
                  )}
                </div>
                <div className="right57">
                  <h3>Xem trước thông báo</h3>
                  <Bubble r={d} />
                  {info}
                  <b>Thời gian gửi</b>
                  <div className="row57">
                    {['Gửi ngay', 'Lên lịch'].map((v, i) => (
                      <button
                        key={v}
                        className="choice57"
                        aria-pressed={later === !!i}
                        onClick={() => schedule(!!i)}
                      >
                        <Icon n={i ? 'cal' : 'send'} />
                        {v}
                      </button>
                    ))}
                  </div>
                  {later && (
                    <label>
                      Ngày và giờ · GMT+7
                      <input
                        type="datetime-local"
                        value={date}
                        onChange={(e) => when(e.target.value)}
                      />
                    </label>
                  )}
                  <small>
                    Danh sách học viên và tùy chọn nhận thông báo được kiểm tra
                    lại khi gửi.
                  </small>
                </div>
              </div>
              <div className="foot57">
                <Button n="disk" label="Lưu nháp" on={() => save('draft')} />
                <Button
                  label={later ? 'Đặt lịch gửi' : 'Tiếp tục gửi'}
                  n={later ? 'cal' : 'send'}
                  theme="solid"
                  on={confirm}
                />
              </div>
            </>
          )}
          {mode === 'confirm' && (
            <>
              <Bubble r={d} />
              {info}
              <Pair
                name="Thời gian"
                value={
                  later
                    ? time(new Date(at).toISOString()) + ' GMT+7'
                    : 'Ngay bây giờ'
                }
              />
              <p className="note57">
                Đây là thông báo thật. Sau khi gửi, bạn không thể thu hồi.
              </p>
              <div className="foot57">
                <Button
                  label="Quay lại"
                  n="prev"
                  on={() => {
                    warn('');
                    view('edit');
                  }}
                />
                <Button
                  label={later ? 'Xác nhận đặt lịch' : 'Xác nhận gửi'}
                  n="send"
                  theme="solid"
                  on={() => save(later ? 'schedule' : 'send')}
                />
              </div>
            </>
          )}
          {mode === 'cancel' && current && (
            <>
              <p>{current.title}</p>
              <p>Bạn có thể chỉnh sửa và đặt lại lịch sau khi hủy.</p>
              <div className="foot57">
                <Button label="Giữ lịch" n="cal" on={() => open()} />
                <Button
                  label="Xác nhận hủy"
                  n="close"
                  theme="danger57"
                  on={() => save('cancel')}
                />
              </div>
            </>
          )}
          {mode === 'detail' &&
            (current ? (
              <>
                <Bubble r={current} />
                <Info
                  r={current}
                  name={current.audience_name}
                  size={
                    current.sent_at
                      ? current.recipients
                      : (data?.groups.find((g) => g.key === current.audience)
                          ?.size ?? 0)
                  }
                />
                <Pair
                  name="Thời gian (GMT+7)"
                  value={
                    current.sent_at || current.scheduled_at
                      ? time((current.sent_at || current.scheduled_at)!)
                      : 'Chưa đặt lịch'
                  }
                />
                <Pill r={current} />
                <div className="foot57">
                  {current.status === 'scheduled' && (
                    <Button
                      label="Hủy lịch"
                      n="close"
                      theme="danger57"
                      on={() => open('cancel', current)}
                    />
                  )}
                  <Button
                    label="Tạo bản sao"
                    n="layers"
                    on={() => compose(current, true)}
                  />
                  {current.sent_at ? (
                    <Button
                      label="Thống kê gửi"
                      n="chart"
                      theme="solid"
                      on={() => open('report', current)}
                    />
                  ) : (
                    <Button
                      label="Chỉnh sửa"
                      n="edit"
                      theme="solid"
                      on={() => compose(current)}
                    />
                  )}
                </div>
              </>
            ) : (
              <p>{error || 'Đang cập nhật…'}</p>
            ))}
          {mode === 'report' && (
            <>
              <Report
                rows={rows}
                one={current}
                open={(r) => open('report', r)}
              />
              <div className="foot57">
                {current && (
                  <>
                    <Button
                      label="Tất cả thống kê"
                      n="chart"
                      on={() => open('report')}
                    />
                    <Button
                      label="Xem chi tiết"
                      n="eye"
                      theme="solid"
                      on={() => open('detail', current)}
                    />
                  </>
                )}
              </div>
            </>
          )}
        </fieldset>
        {busy && <p>Đang xử lý…</p>}
        {problem && <p role="alert">{problem}</p>}
      </dialog>
    </main>
  );
}
