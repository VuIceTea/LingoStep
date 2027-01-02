'use client';
import Storage from './storage';
import { useState, useEffect, useRef } from 'react';
import {
  PiHardDriveLight,
  PiMonitorLight,
  PiPhoneLight,
  PiShareNetworkLight,
  PiGearSixLight,
  PiArrowCounterClockwiseLight,
  PiFloppyDiskLight,
  PiImageLight,
  PiEyeLight,
  PiEnvelopeSimpleLight,
  PiMapPinLight,
  PiCalendarLight,
  PiCaretRightLight,
  PiXLight,
} from 'react-icons/pi';
import { FaFacebook, FaYoutube, FaInstagram, FaTiktok } from 'react-icons/fa6';
import { defaults, type Site, Maintenance, Social } from '../../site';
import './settings.css';
const path = '/api/auth/admin-settings';
const tabs = [
  'Thông tin chung',
  'Liên hệ',
  'Mạng xã hội',
  'Bảo trì',
  'Lưu trữ',
];
const headings = [
  'Thông tin website',
  'Thông tin liên hệ',
  'Liên kết mạng xã hội',
  'Chế độ bảo trì',
];
const hints = [
  'Logo và thông tin hiển thị trên website LingoStep.',
  'Cung cấp các kênh hỗ trợ cho học viên.',
  'Để trống liên kết nếu muốn ẩn kênh trên chân trang.',
  'Khi bật, học viên sẽ thấy thông báo bảo trì. Admin vẫn có thể truy cập. Thời gian dự kiến tính theo giờ Việt Nam, cần tắt bảo trì thủ công.',
];
type Key = Exclude<keyof Site, 'on' | 'revision' | 'logo'>;
const fields: [Key, string, string?, number?][][] = [
  [
    ['name', 'Tên website', 'text', 60],
    ['url', 'Địa chỉ website', 'url', 400],
    ['slogan', 'Khẩu hiệu', 'text', 160],
    ['desc', 'Mô tả website', 'textarea', 600],
  ],
  [
    ['email', 'Email hỗ trợ', 'email', 254],
    ['phone', 'Hotline', 'tel', 40],
    ['address', 'Địa chỉ', 'text', 250],
    ['hours', 'Giờ làm việc', 'text', 160],
  ],
  [
    ['fb', 'Facebook', 'url', 400],
    ['yt', 'YouTube', 'url', 400],
    ['ig', 'Instagram', 'url', 400],
    ['tt', 'TikTok', 'url', 400],
  ],
  [
    ['title', 'Tiêu đề trang bảo trì', 'text', 120],
    ['msg', 'Thông báo đến học viên', 'textarea', 800],
    ['until', 'Dự kiến hoạt động trở lại', 'datetime-local'],
  ],
];
const hosts = ['facebook.com', 'youtube.com', 'instagram.com', 'tiktok.com'];
function Mark({ d }: { d: Site }) {
  return (
    <div className="mark19">
      <img src={d.logo || '/icon.svg'} alt="Logo" />
    </div>
  );
}
function Preview({ d }: { d: Site }) {
  return (
    <div className="preview19">
      <div className="flex19">
        <Mark d={d} />
        <strong>
          {d.name === 'LingoStep' ? (
            <>
              Lingo<span>Step</span>
            </>
          ) : (
            d.name
          )}
        </strong>
      </div>
      <p>
        <b>{d.slogan}</b>
      </p>
      <p>{d.desc}</p>
      {[d.email, d.phone, d.address, d.hours].map((v, j) => {
        const I = [PiEnvelopeSimpleLight, PiPhoneLight, PiMapPinLight, PiCalendarLight][j];
        return v ? (
          <div key={j} className="contact19">
            <I />
            {v}
          </div>
        ) : null;
      })}
      <Social site={d} />
    </div>
  );
}
export default function Settings() {
  const [saved, set] = useState<Site>(),
    [d, edit] = useState(defaults),
    [i, tab] = useState(0),
    [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [notice, tell] = useState(''),
    [confirm, ask] = useState(false);
  const file = useRef<HTMLInputElement>(null),
    dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (location.hash === '#storage') tab(4);
  }, []);
  useEffect(() => {
    const ac = new AbortController();
    fetch(path, { signal: ac.signal, cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const v = { ...defaults, url: location.origin, ...(await r.json()) };
        if (!ac.signal.aborted) {
          set(v);
          edit(v);
        }
      })
      .catch(() => {
        if (!ac.signal.aborted)
          fail('Không thể tải cài đặt. Vui lòng tải lại trang.');
      });
    return () => ac.abort();
  }, []);
  function change(p: Partial<Site>) {
    edit((x) => ({ ...x, ...p }));
    tell('');
    fail('');
  }
  async function upload(f?: File) {
    if (!f) return;
    wait(true);
    try {
      if (
        !['image/jpeg', 'image/png', 'image/webp'].includes(f.type) ||
        f.size > 2097152
      )
        throw Error();
      const img = await createImageBitmap(f);
      const canvas = document.createElement('canvas'),
        scale = Math.min(1, 256 / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas
        .getContext('2d')!
        .drawImage(img, 0, 0, canvas.width, canvas.height);
      img.close();
      const logo = canvas.toDataURL('image/webp', 0.9);
      if (!logo.startsWith('data:image/webp;') || logo.length > 82000)
        throw Error();
      change({ logo });
    } catch {
      fail('Chọn ảnh PNG, JPG hoặc WebP hợp lệ, tối đa 2 MB.');
    } finally {
      wait(false);
    }
  }
  function modal(c: boolean) {
    ask(c);
    dialog.current?.showModal();
  }
  async function save(confirmed = false) {
    for (const [n, group] of fields.entries())
      for (const [j, [k, label, type]] of group.entries()) {
        const v = d[k].trim();
        if (!v && (n === 2 || k === 'until')) continue;
        try {
          if (
            !v ||
            (type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) ||
            (type === 'tel' && !/^[+() .0-9-]+$/.test(v))
          )
            throw Error();
          if (type === 'url') {
            const u = new URL(v);
            if (
              !['https:', 'http:'].includes(u.protocol) ||
              u.username ||
              u.password ||
              (n === 2 &&
                u.hostname !== hosts[j] &&
                !u.hostname.endsWith('.' + hosts[j]))
            )
              throw Error();
          }
        } catch {
          tab(n);
          fail(
            'Vui lòng kiểm tra ' +
              label.toLowerCase() +
              (n === 2 ? ' (' + hosts[j] + ')' : '') +
              '.',
          );
          return;
        }
      }
    if (d.on && !saved?.on && !confirmed) return modal(true);
    dialog.current?.close();
    wait(true);
    fail('');
    try {
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(d),
      });
      if (!res.ok) {
        fail(
          res.status === 409
            ? 'Cài đặt đã thay đổi ở nơi khác. Tải lại trang trước khi sửa.'
            : 'Không lưu được. Kiểm tra thông tin và quyền quản trị.',
        );
        return;
      }
      const next = await res.json();
      set(next);
      edit(next);
      tell('Đã lưu cài đặt website.');
      window.dispatchEvent(new CustomEvent('site:update', { detail: next }));
    } catch {
      fail('Lỗi kết nối. Tải lại để kiểm tra kết quả lưu.');
    } finally {
      wait(false);
    }
  }
  const dirty = JSON.stringify(saved) !== JSON.stringify(d),
    preview = i === 3 ? <Maintenance site={d} /> : <Preview d={d} />,
    legend = i === 3 ? 'Trang bảo trì dành cho học viên' : 'Chân trang website';
  return (
    <main id="sys">
      <div className="title">
        <div>
          <h1>Cài đặt hệ thống</h1>
          <p>Quản lý thương hiệu, thông tin liên hệ và trạng thái website.</p>
        </div>
        <div
          className="flex19"
          style={i === 4 ? { display: 'none' } : undefined}
        >
          <button
            className="btn white"
            disabled={!saved || busy}
            onClick={() => {
              if (saved) edit(saved);
              tell('');
              fail('');
            }}
          >
            <PiArrowCounterClockwiseLight />
            Hoàn tác
          </button>
          <button
            className="btn solid"
            disabled={!saved || busy}
            onClick={() => save()}
          >
            <PiFloppyDiskLight />
            Lưu thay đổi
          </button>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {!saved ? (
        !error && <p>Đang tải…</p>
      ) : (
        <>
          <div className="bar19 box">
            {tabs.map((t, j) => {
              const I = [PiMonitorLight, PiPhoneLight, PiShareNetworkLight, PiGearSixLight, PiHardDriveLight][
                j
              ];
              return (
                <button
                  key={t}
                  className={i === j ? 'active' : ''}
                  onClick={() => tab(j)}
                >
                  <I />
                  {t}
                </button>
              );
            })}
          </div>
          {i === 4 ? (
            <Storage editable />
          ) : (
            <div className="cols19">
              <section className="box panel19">
                <h2>{headings[i]}</h2>
                <p>{hints[i]}</p>
                {i === 0 && (
                  <div className="logo19">
                    <Mark d={d} />
                    <div>
                      <b>Logo website</b>
                      <small>PNG, JPG hoặc WebP · Tối đa 2 MB</small>
                      <div className="flex19">
                        <button
                          disabled={busy}
                          onClick={() => file.current?.click()}
                        >
                          <PiImageLight />
                          Tải logo lên
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => change({ logo: '' })}
                        >
                          Dùng mặc định
                        </button>
                      </div>
                    </div>
                    <input
                      ref={file}
                      hidden
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => {
                        void upload(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </div>
                )}
                {i === 3 && (
                  <div className="state19">
                    <b>Bật bảo trì</b>
                    <button
                      disabled={busy}
                      className="toggle19"
                      role="switch"
                      aria-label="Bật bảo trì"
                      aria-checked={d.on}
                      onClick={() => change({ on: !d.on })}
                    />
                  </div>
                )}
                <div className="fields19">
                  {fields[i].map(([k, l, t, maxLength], j) => {
                    const I = [FaFacebook, FaYoutube, FaInstagram, FaTiktok][j];
                    const props = {
                      value: d[k],
                      maxLength,
                      disabled: busy,
                      onChange: (
                        e: React.ChangeEvent<
                          HTMLInputElement | HTMLTextAreaElement
                        >,
                      ) => change({ [k]: e.target.value }),
                    };
                    return (
                      <label
                        key={k}
                        className={
                          i === 3 || (i !== 2 && j >= 2) ? 'wide19' : ''
                        }
                      >
                        {i === 2 ? (
                          <span className="socialInput19">
                            <I
                              color={
                                ['#1877f2', '#f00', '#c13584', '#101010'][j]
                              }
                            />
                            {l}
                          </span>
                        ) : (
                          l
                        )}
                        {t === 'textarea' ? (
                          <textarea rows={3} {...props} />
                        ) : (
                          <input
                            type={t}
                            placeholder={
                              i === 2 ? 'https://' + hosts[j] + '/…' : l
                            }
                            {...props}
                          />
                        )}
                      </label>
                    );
                  })}
                </div>
              </section>
              <div>
                <section className="box panel19">
                  <div className="flex19 apart19">
                    <h2>Xem trước</h2>
                    <button className="link" onClick={() => modal(false)}>
                      <PiEyeLight /> Phóng to
                    </button>
                  </div>
                  <p>{legend}</p>
                  {preview}
                </section>
                <div className={'state19 ' + (saved.on ? 'warn19' : '')}>
                  <PiMonitorLight />
                  <b>
                    {saved.on ? 'Chế độ bảo trì' : 'Website đang hoạt động'}
                  </b>
                  <button className="link" onClick={() => tab(3)}>
                    Cài đặt <PiCaretRightLight />
                  </button>
                </div>
                <p className="hint19" role="status">
                  <b>{dirty ? 'Có thay đổi chưa lưu.' : notice}</b>
                </p>
              </div>
            </div>
          )}
        </>
      )}
      <dialog ref={dialog} id="review">
        <div className="flex19 apart19">
          <h2>{confirm ? 'Bật chế độ bảo trì?' : legend}</h2>
          <button
            className="round"
            aria-label="Đóng"
            onClick={() => dialog.current?.close()}
          >
            <PiXLight />
          </button>
        </div>
        {confirm ? (
          <>
            <p>
              Học viên sẽ thấy trang bảo trì thay cho nội dung học tập. Quản trị
              viên vẫn có thể đăng nhập.
            </p>
            <div className="flex19" style={{ marginTop: 20 }}>
              <button
                className="btn white"
                onClick={() => dialog.current?.close()}
              >
                Hủy
              </button>
              <button className="btn solid" onClick={() => save(true)}>
                Xác nhận bật
              </button>
            </div>
          </>
        ) : (
          preview
        )}
      </dialog>
    </main>
  );
}
