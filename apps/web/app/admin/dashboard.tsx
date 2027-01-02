'use client';
import { useHeaderMenu } from './use-header-menu';
import { AccountMenu } from './account-menu';
import {SupportBell,useSupportBell} from './support/bell';
import {AlertList,useAlerts} from './monitor/alerts';
import { useState, useRef, useEffect, type ReactNode } from 'react';
import { Icon, Logo, StatIcon, colors, tints, type SymbolName } from './icons';
import { Chart, Ring, Select, Spark, fmt, type Day } from './charts';
import './admin.css';
import './responsive.css';
type Course = {
  title: string;
  slug: string;
  cover: string | null;
  exam: string;
  count: number;
  completed: number;
  lessons: number;
};
type Overview = {
  adminSections?: number[];
  sections?: number[];
  assigned?: { id: string; title: string; count: number; rights: string[] }[];
  name: string;
  students: number;
  courses: number;
  pending: number;
  media: number;
  decks: number;
  daily: Day[];
  previous: Day[];
  distribution: { name: string; count: number }[];
  top: Course[];
  events: { kind: number; name: string; title: string; at: string }[];
};
const navs = [
  'Tổng quan',
  'Học viên',
  'Khóa học',
  'Danh mục kỳ thi',
  'Đề thi',
  'Ngân hàng câu hỏi',
  'Flashcard',
  'Chứng chỉ',
  'Thư viện media',
  'Thông báo',
  'Báo cáo vi phạm',
  'Cài đặt',
  'Lượt thi',
  'Vai trò & phân quyền',
  'Phân công giáo viên',
  'Ghi danh học viên',
  'Báo cáo & thống kê',
  'Đơn hàng','Mã giảm giá','Khuyến mãi','Nhật ký hoạt động','Sao lưu & khôi phục','Sức khỏe hệ thống','Phiên đăng nhập','Bảo mật','Trang chủ','Trang nội dung','FAQ','Hỗ trợ học viên','Đánh giá khóa học','Liên hệ & góp ý','Email hệ thống',
];
const symbols: SymbolName[] = [
  'home',
  'users',
  'book',
  'layers',
  'test',
  'bank',
  'cards',
  'award',
  'media',
  'bell',
  'flag',
  'settings',
  'chart',
  'permissions',
  'teacher',
  'plus',
  'trend23',
  'receipt24',
  'promo',
  'flash28',
  'history30',
  'backup',
  'pulse',
  'screen',
  'shield',
  'site',
  'paper',
  'faq',
  'headset',
  'star46',
  'inbox',
  'supportMail',
];
const ranges = [7, 30, 90],
  metrics = [
    'Tổng học viên',
    'Khóa học đang mở',
    'Lượt làm bài thi',
    'Chứng chỉ đã cấp',
  ];
const fields = ['students', 'courses', 'tests', 'credentials'] as const;
const labels = [
  'Học viên mới',
  'Khóa học mới đang mở',
  'Lượt nộp bài',
  'Chứng chỉ cấp mới',
];
const total = (arr: Day[], key: (typeof fields)[number]) =>
  arr.reduce((s, d) => s + d[key], 0);
function csv(d: Overview) {
  const rows = d.daily.map((a) =>
    [a.date, a.lessons, a.tests, a.students, a.courses, a.credentials].join(
      ',',
    ),
  );
  const blob = new Blob(
    [
      '\ufeffNgày,Bài học hoàn thành,Bài thi đã nộp,Học viên mới,Khóa học mới đang mở,Chứng chỉ đã cấp\r\n' +
        rows.join('\r\n'),
    ],
    { type: 'text/csv;charset=utf-8' },
  );
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download =
    'LingoStep-' + d.daily[0].date + '-' + d.daily.at(-1)!.date + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
function cover(c: Course) {
  if (c.cover?.startsWith('cover-')) return '/home/' + c.cover + '.webp';
  const img =
    c.cover &&
    [
      'office',
      'foundation',
      'listening',
      'writing',
      'essay',
      'campus',
      'login',
      'flashcard',
    ].includes(c.cover)
      ? c.cover
      : c.exam === 'IELTS'
        ? 'writing'
        : c.exam === 'TOEIC'
          ? 'listening'
          : 'foundation';
  return '/home/' + img + '.webp';
}
function completion(c: Course) {
  return c.count ? Math.round((100 * c.completed) / c.count) : 0;
}
function Blank({ children }: { children: ReactNode }) {
  return (
    <div className="blank14">
      <Icon n="chart" />
      {children}
    </div>
  );
}
function useDashboardData(url: string) {
  const [retry, reload] = useState(0);
  const [result, set] = useState<{ url: string; data?: Overview; error?: number }>();
  useEffect(() => {
    const controller = new AbortController();
    fetch(url, {
      method: 'POST',
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (r) => {
        if (controller.signal.aborted) return;
        if (!r.ok) {
          set({ url, error: r.status });
          return;
        }
        const next = await r.json();
        if (!controller.signal.aborted) set({ url, data: { daily: [], previous: [], distribution: [], ...next } });
      })
      .catch(() => {
        if (!controller.signal.aborted) set({ url, error: 503 });
      });
    return () => controller.abort();
  }, [url, retry]);

  function retryRequest() {
    set(undefined);
    reload((n) => n + 1);
  }
  return { ...(result?.url === url ? result : {}), retryRequest };
}

export default function Dashboard({
  children,
  active = 1,
}: {
  children?: ReactNode;
  active?: number;
}) {
  const [range, change] = useState(0),
    [open, toggle] = useState(false);
  const bell = useHeaderMenu();
  const view = children ? (active === 0 ? 'search' : 'navigation') : 'overview';
  const { data, error, retryRequest } = useDashboardData(
    `/api/auth/admin-dashboard?days=${ranges[range]}&view=${view}`,
  );
  const alerts=useAlerts(!!data&&!data.sections), supportBell=useSupportBell(!!data&&!data.sections && (!data.adminSections || data.adminSections.includes(28))),unread=(alerts.inbox?.unread??0)+(supportBell?.unread??0);
  const [modal, show] = useState<{ title: string; body: ReactNode }>();
  const dialog = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') toggle(false);
      if (e.ctrlKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        input.current?.focus();
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  function panel(title: string, body: ReactNode) {
    toggle(false);
    show({ title, body });
    dialog.current?.showModal();
  }
  if (!data || error)
    return (
      <div id="admin14">
        <div className="blank14" role="status" style={{ minHeight: '90vh' }}>
          <Logo />
          {!error ? (
            'Đang tải tổng quan…'
          ) : error === 401 ? (
            <a href="/login">Đăng nhập để tiếp tục →</a>
          ) : error === 403 ? (
            <>
              Tài khoản này không có quyền quản trị.
              <a href="/">Về trang chủ →</a>
            </>
          ) : (
            <button onClick={retryRequest}>
              Không tải được dữ liệu. Thử lại
            </button>
          )}
        </div>
      </div>
    );
  const d = data;
  const visible = d.sections ?? d.adminSections;
  const values = [
    d.students,
    d.courses,
    total(d.daily, 'tests'),
    total(d.daily, 'credentials'),
  ];
  const initials = d.name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((v) => v[0])
    .join('')
    .toUpperCase();
  async function progress(id: string, title: string, count: number) {
    try {
      const r = await fetch('/api/auth/teacher-progress?course=' + id, {
        cache: 'no-store',
      });
      if (!r.ok) throw Error();
      const rows: {
        id: string;
        user: { display_name: string };
        _count: { lessonProgresses: number };
      }[] = await r.json();
      panel(
        title,
        rows.length ? (
          rows.map((x) => (
            <div className="event" key={x.id}>
              {x.user.display_name} · {x._count.lessonProgresses}/{count} bài
              học
            </div>
          ))
        ) : (
          <p>Chưa có học viên.</p>
        ),
      );
    } catch {
      panel(title, <p>Không thể truy cập tiến độ.</p>);
    }
  }
  function events(limit = 15) {
    const names = [
      'đã ghi danh',
      'đã nộp bài',
      'được cấp chứng chỉ',
      'đã đăng ký tài khoản học viên',
    ];
    const ids: SymbolName[] = ['cap', 'test', 'award', 'users'];
    return d.events.length ? (
      d.events.slice(0, limit).map((e, i) => (
        <div className="event" key={i}>
          <div
            className="ico"
            style={{ background: tints[e.kind], color: colors[e.kind] }}
          >
            <Icon n={ids[e.kind]} />
          </div>
          <div>
            <b>{e.name}</b> {names[e.kind]} {e.title}
            <small>
              {new Date(e.at).toLocaleString('vi-VN', {
                timeZone: 'Asia/Ho_Chi_Minh',
                dateStyle: 'short',
                timeStyle: 'short',
              })}
            </small>
          </div>
        </div>
      ))
    ) : (
      <Blank>Chưa có hoạt động trong kỳ.</Blank>
    );
  }
  function course(c: Course) {
    panel(
      c.title,
      <>
        <img
          style={{
            width: '100%',
            height: 160,
            objectFit: 'cover',
            borderRadius: 15,
          }}
          src={cover(c)}
          alt=""
        />
        <p>
          {c.exam} · {c.lessons} bài học
        </p>
        <p>
          {fmt(c.count)} ghi danh trong kỳ · {fmt(c.completed)} đã hoàn thành
        </p>
        <a href={'/courses/' + encodeURIComponent(c.slug)}>Mở khóa học →</a>
      </>,
    );
  }
  function entry(c: Course) {
    return (
      <button key={c.slug} className="entry" onClick={() => course(c)}>
        <span>
          {c.title}
          <small>{fmt(c.count)} ghi danh</small>
        </span>
        <Icon n="arrow" />
      </button>
    );
  }
  function tests(index = -1) {
    panel(
      index < 0 ? 'Phân bổ lượt thi' : d.distribution[index].name,
      d.distribution.length ? (
        d.distribution.map(
          (v, i) =>
            (index === -1 || index === i) && (
              <div className="entry" key={v.name}>
                <span>{v.name}</span>
                {fmt(v.count)} lượt nộp
              </div>
            ),
        )
      ) : (
        <Blank>Chưa có bài thi được nộp.</Blank>
      ),
    );
  }
  function detail(i: number) {
    const key = fields[i];
    panel(
      metrics[i],
      <>
        <p>
          {labels[i]} trong {ranges[range]} ngày qua
        </p>
        <h2>{fmt(total(d.daily, key))}</h2>
        <p>Kỳ trước · {fmt(total(d.previous, key))}</p>
        {i === 1 ? d.top.map(entry) : events(3)}
      </>,
    );
  }
  function go(i: number) {
    toggle(false);
    if (i === 6) return location.assign('/admin/flashcards');
    if (i === 12) return location.assign('/admin/attempts');
    if (i === 5) return location.assign('/admin/question-bank');
    if (i === 3) return location.assign('/admin/exam-types');
    if (i === 8) return location.assign('/admin/media');
    if (i === 1 || i === 2) {
      location.assign(i === 1 ? '/admin/users' : '/admin/courses');
      return;
    }
    if (!i) {
      if (children) {
        location.assign('/admin');
        return;
      }
      dialog.current?.close();
      window.scrollTo(0, 0);
      return;
    }
    if (i === 7) return location.assign('/admin/credentials');
    if (i === 4) return location.assign('/admin/tests');
    if (i === 9) return location.assign('/admin/notifications');
    if (i === 10) return location.assign('/admin/reports');
    if(i===31)return location.assign('/admin/emails');
    if(i===30)return location.assign('/admin/contacts');
    if(i===29)return location.assign('/admin/reviews');
    if(i===28)return location.assign('/admin/support');
    if(i===27)return location.assign('/admin/faq');
    if(i===26)return location.assign('/admin/content-pages');
    if(i===25)return location.assign('/admin/homepage');
    if(i===24)return location.assign('/admin/security');
    if(i===23)return location.assign('/admin/sessions');
    if(i===22)return location.assign('/admin/monitor');
    if(i===21)return location.assign('/admin/backups');
    if(i===20)return location.assign('/admin/audit');
    if(i===19)return location.assign('/admin/promotions');
    if(i===18)return location.assign('/admin/vouchers');
    if (i === 17) return location.assign('/admin/orders');
    if (i === 16) return location.assign('/admin/analytics');
    if (i === 15) return location.assign('/admin/enrollments');
    if (i === 14) return location.assign('/admin/assignments');
    if (i === 13) return location.assign('/admin/permissions');
    if (i === 11) return location.assign('/admin/settings');
    panel(navs[i], <p>{fmt(d.pending) + ' báo cáo đang chờ xử lý'}</p>);
  }
  function search() {
    const q = input.current!.value.trim().toLowerCase();
    const links = navs.flatMap((s, i) =>
      (!visible || visible.includes(i)) && s.toLowerCase().includes(q)
        ? [
            <button className="entry" key={i} onClick={() => go(i)}>
              {s}
            </button>,
          ]
        : [],
    );
    const results = [
      ...links,
      ...d.top.filter((c) => c.title.toLowerCase().includes(q)).map(entry),
    ];
    panel(
      'Tìm trong bảng tổng quan',
      results.length ? results : <p>Không tìm thấy nội dung phù hợp.</p>,
    );
  }
  return (
    <div id="admin14" className={open ? 'open' : ''}>
      <div id="shade" onClick={() => toggle(false)} />
      <aside>
        <Logo />
        <div className="nav14" id="admin-navigation" role="navigation">
          {[0, 22, 24, 25, 26, 27, 28, 29, 30, 31, 16, 17, 18, 19, 20, 21, 23, 1, 2, 14, 15, 3, 4, 5, 12, 6, 7, 8, 9, 10, 13, 11]
            .filter((i) => !visible || visible.includes(i))
            .map((i) => (
              <div key={navs[i]}>
                {[0, 2, 9].includes(i) && (
                  <label>
                    {i === 0
                      ? 'Điều hành'
                      : i === 2
                        ? 'Quản lý học tập'
                        : 'Hệ thống'}
                  </label>
                )}
                <button
                  data-nav={i}
                  className={i === (children ? active : 0) ? 'active' : ''}
                  onClick={() => go(i)}
                >
                  <Icon n={symbols[i]} />
                  {navs[i]}
                  {i === 10 && d.pending > 0 && <em>{d.pending}</em>}
                </button>
              </div>
            ))}
        </div>
        <div className="foot14">
          <button onClick={() => location.assign('/')}>
            <Icon n="exit" />
            Trang học viên
          </button>
        </div>
      </aside>
      <div className="head14">
        <button
          className="mobile"
          aria-label="Menu" aria-expanded={open} aria-controls="admin-navigation"
          onClick={() => toggle(true)}
        >
          <Icon n="menu" />
        </button>
        <label className="search">
          <Icon n="search" />
          <input
            ref={input}
            placeholder={active===0?'Tìm chức năng…':active===31?'Tìm mẫu hoặc email…':active===30?'Tìm người gửi, email, nội dung…':active===29?'Tìm học viên, nhận xét…':active===28?'Tìm mẫu, nhân viên, yêu cầu…':active===27?'Tìm câu hỏi, câu trả lời…':active===26?'Tìm trang nội dung…':active===25?'Tìm banner, khu vực…':active===24?'Tìm cảnh báo, email, IP…':active===23?'Tìm tài khoản, thiết bị hoặc IP…':active===22?'Tìm cảnh báo sự cố…':active===21?'Tìm mã bản sao, người thực hiện…':active===20?'Tìm tài khoản, nội dung…':active===19?'Tìm chương trình hoặc khóa học…':active===18?'Tìm mã hoặc khóa học…':active===17?"Tìm mã đơn, giao dịch, học viên…":active===16?'Tìm khóa học…':'Tìm kiếm nhanh…'}
            onChange={e=>{if(active===16||active===17||active===18||active===19||active===20||active===21||active===22||active===23||active===24||active===25||active===26||active===27||active===28||active===29||active===30||active===31) window.dispatchEvent(new CustomEvent('admin-search',{detail:e.currentTarget.value}))}}
            aria-label="Tìm kiếm"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                if (children && active!==0)
                  window.dispatchEvent(
                    new CustomEvent('admin-search', {
                      detail: e.currentTarget.value,
                    }),
                  );
                else search();
              }
            }}
          />
          <small>Ctrl K</small>
        </label>
        <div ref={bell.root} className="bell14">
          <button
            ref={bell.trigger}
            className={'round ' + (unread ? 'count33' : !d.pending ? 'quiet' : '')}
            aria-label="Thông báo"
            aria-expanded={bell.open}
            aria-controls={bell.open ? 'bell-list14' : undefined}
            onClick={() => bell.toggle(!bell.open)}
          >
            <Icon n="bell" />
            {unread > 0 && <span>{unread > 99 ? '99+' : unread}</span>}
          </button>
          {bell.open && (
            <section id="bell-list14" aria-label="Danh sách thông báo">
              <div className="bell-title14">
                <h2>Thông báo</h2>
                <button aria-label="Đóng thông báo" onClick={() => {
                  bell.toggle(false);
                  bell.trigger.current?.focus();
                }}><Icon n="close" /></button>
              </div>
              {!d.sections && <>
                {(!visible || visible.includes(28)) && <SupportBell data={supportBell} />}
                <AlertList {...alerts} />
              </>}
              {(!visible || visible.includes(10)) && <button className="entry" onClick={() => {
                bell.toggle(false);
                go(10);
              }}>{d.pending} báo cáo chờ xử lý</button>}
              <h3>Hoạt động gần đây</h3>
              {events(5)}
            </section>
          )}
        </div>
        <AccountMenu name={d.name} initials={initials} role={d.sections ? 'Giáo viên' : 'Quản trị viên'} />
      </div>
      {d.assigned && active === 2 && location.pathname === '/admin/courses' ? (
        <main>
          <h1>Khóa học được phân công</h1>
          {!d.assigned.length && <p>Chưa có khóa học được giao.</p>}
          {d.assigned.map((x) => (
            <section
              key={x.id}
              className="box"
              style={{ padding: 20, marginTop: 18 }}
            >
              <h2>{x.title}</h2>
              <button
                className="btn white"
                onClick={() =>
                  location.assign('/admin/courses/' + x.id + '/lessons')
                }
              >
                Nội dung khóa học
              </button>
              {x.rights.includes('course.progress') && (
                <button
                  className="btn solid"
                  onClick={() => progress(x.id, x.title, x.count)}
                >
                  Xem tiến độ
                </button>
              )}
            </section>
          ))}
        </main>
      ) : visible && !visible.includes(children ? active : 0) ? (
        <main>
          <h1>{d.sections ? 'Khu vực giảng dạy' : 'Bạn chưa được cấp quyền truy cập'}</h1>
          <p>Chọn chức năng được cấp quyền.</p>
          {visible.map((i) => (
            <button className="btn white" key={i} onClick={() => go(i)}>
              {navs[i]}
            </button>
          ))}
        </main>
      ) : (
        (children ?? (
          <main>
            <div className="title">
              <div>
                <h1>Tổng quan</h1>
                <p>Chào {d.name}, đây là tình hình học tập trên LingoStep.</p>
              </div>
              <div className="row14">
                <Select
                  white
                  items={ranges.map((v) => v + ' ngày qua')}
                  value={range}
                  change={change}
                />
                <button className="btn solid" onClick={() => csv(d)}>
                  <Icon n="download" /> Xuất báo cáo
                </button>
              </div>
            </div>
            <section className="stats">
              {metrics.map((title, i) => {
                const field = fields[i],
                  current = total(d.daily, field),
                  prev = total(d.previous, field),
                  pct = prev
                    ? Math.round(((current - prev) * 1000) / prev) / 10
                    : null;
                return (
                  <button
                    key={title}
                    className="metric box"
                    title={labels[i] + ' trong kỳ'}
                    onClick={() => detail(i)}
                  >
                    <div className="row14">
                      <StatIcon index={i} />
                      {title}
                    </div>
                    <b className="value">{fmt(values[i])}</b>
                    <Spark values={d.daily.map((day) => day[field])} i={i} />
                    <span
                      className={
                        'trend ' +
                        (i > 1 && pct !== null && pct < 0 ? 'negative' : '')
                      }
                    >
                      {i < 2 || pct === null ? (
                        '+' + fmt(current)
                      ) : (
                        <>
                          {pct !== 0 && <Icon n="up" />}
                          {fmt(Math.abs(pct))}%
                        </>
                      )}
                    </span>
                    <small>
                      {i < 2 || pct === null
                        ? 'mới trong kỳ'
                        : 'so với kỳ trước'}
                    </small>
                  </button>
                );
              })}
            </section>
            <div className="grid">
              <Chart daily={d.daily} />
              <Ring items={d.distribution} show={tests} />
            </div>
            <div className="grid">
              <section className="box table">
                <div className="row14">
                  <h2>Khóa học nổi bật</h2>
                  <button className="link" onClick={() => go(2)}>
                    Xem tất cả <Icon n="arrow" />
                  </button>
                </div>
                <table>
                  <thead>
                    <tr>
                      <th>Khóa học</th>
                      <th>Ghi danh</th>
                      <th>Hoàn thành</th>
                      <th>Bài học</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.top.slice(0, 4).map((c) => (
                      <tr
                        key={c.slug}
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') course(c);
                        }}
                        onClick={() => course(c)}
                      >
                        <td>
                          <div className="course14">
                            <img alt="" src={cover(c)} />
                            <div>
                              {c.title}
                              <small>{c.exam}</small>
                            </div>
                          </div>
                        </td>
                        <td>{fmt(c.count)}</td>
                        <td>
                          <i className="bar">
                            <i style={{ width: completion(c) + '%' }} />
                          </i>
                          {c.count ? completion(c) + '%' : '—'}
                        </td>
                        <td>{c.lessons}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!d.top.length && <Blank>Chưa có khóa học đang mở.</Blank>}
              </section>
              <section className="box">
                <div className="row14">
                  <h2>Hoạt động gần đây</h2>
                  <button className="link" onClick={() => go(9)}>
                    Xem tất cả <Icon n="arrow" />
                  </button>
                </div>
                {events(4)}
              </section>
            </div>
            <div className="note">
              Thống kê theo giờ Việt Nam · {d.daily[0].date} –{' '}
              {d.daily.at(-1)!.date}
            </div>
          </main>
        ))
      )}
      <dialog ref={dialog}>
        <div className="row14">
          <h2>{modal?.title}</h2>
          <button aria-label="Đóng" onClick={() => dialog.current?.close()}>
            <Icon n="close" />
          </button>
        </div>
        {modal?.body}
      </dialog>
    </div>
  );
}
