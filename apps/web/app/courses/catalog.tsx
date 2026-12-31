'use client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Header } from '../home/header';
import { Footer } from '../home/footer';
import { Panel } from '../home/panel';
import { policies } from '../home/policies';
import { StudentDialog } from '../student/dialog';
import type { Account } from '../student/client';
import '../student/student.css';
import './courses.css';
import {DiscountBadge,useOffers,SalePrice} from './offers';

export type Card = {
  id: string;
  slug: string;
  title: string;
  description: string;
  exam_type: { name: string; code: string };
  price: number | null;
  level: number | null;
  skills: string[];
  cover: string | null;
  _count: { lessions: number };
};
const groups = [
  ['Trình độ', 'Cơ bản', 'Trung bình', 'Nâng cao'],
  [
    'Học phí',
    'Miễn phí',
    'Dưới 500.000 ₫',
    '500.000 – 749.999 ₫',
    'Từ 750.000 ₫',
  ],
  ['Kỹ năng', 'Nghe', 'Đọc', 'Viết', 'Từ vựng', 'Ngữ pháp', 'Nói'],
  ['Số bài học', 'Dưới 30 bài', '30 – 40 bài', 'Trên 40 bài'],
];
export const skills = [
  'listening',
  'reading',
  'writing',
  'vocabulary',
  'grammar',
  'speaking',
];
const sorts = [
  'Đề xuất',
  'Giá thấp đến cao',
  'Giá cao đến thấp',
  'Tên A → Z',
  'Tên Z → A',
];
const money = (v: number) => v.toLocaleString('vi-VN') + ' ₫';
export function Level({ level }: { level: number }) {
  return (
    <span className={'lv6 l' + level}>
      <svg
        aria-hidden
        width="15"
        height="14"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      >
        {['M2 12V9', 'M7 12V6', 'M12 12V2'].map((d, i) => (
          <path key={d} opacity={i < level ? 1 : 0.23} d={d} />
        ))}
      </svg>
      {groups[0][level]}
    </span>
  );
}
export function Mark({ d }: { d: string }) {
  return (
    <svg
      aria-hidden
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  );
}
export const down = <Mark d="M6 9l6 6 6-6" />,
  filter = (
    <Mark d="M3 7h4m6 0h8M3 17h8m6 0h4M13 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M17 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0" />
  );
function Price({ value }: { value: number | null }) {
  return (
    <strong className={value === 0 ? 'free6' : value === null ? 'pending' : ''}>
      {value === null ? 'Chưa có giá' : value ? money(value) : 'Miễn phí'}
    </strong>
  );
}
export function Tile({
  card: c, offer,
  show,
  children,
  badge,
}: {
  offer?:React.ReactNode;card: Pick<
    Card,
    'title' | 'cover' | 'exam_type' | 'level' | '_count' | 'price'
  >;
  children?: React.ReactNode;
  badge?: React.ReactNode;
} & ({ show: () => void } | { show?: never; children: React.ReactNode })) {
  const t =
    c.exam_type.code === 'TOEIC' ? 1 : c.exam_type.code === 'IELTS' ? 2 : 3;
  const img = c.cover || ['', 'office', 'listening', 'foundation'][t];
  return (
    <div className="tile6">
      <div
        className="photo6"
        style={{ backgroundImage: 'url(/home/' + img + '.webp)' }}
      >
        <b className={'t' + t}>
          <Mark
            d={
              [
                '',
                'M3 8h18v12H3zM8 8V4h8v4M3 12q9 4 18 0M12 12v4',
                'M2 9l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6M22 9v9',
                'M12 7Q7 4 2 5v14q5-1 10 2 5-3 10-2V5Q17 4 12 7v14',
              ][t]
            }
          />
          <span title={c.exam_type.name}>{c.exam_type.name}</span>
        </b>
        {badge}
      </div>
      <section>
        <div className="meta6">
          {c.level && <Level level={c.level} />}
          <Mark d="M3 4h18v16H3zM10 9v6l5-3z" />
          {c._count.lessions} bài học
        </div>
        <h3>{c.title}</h3>
        {offer}
        {show ? (
          <div className="price6">
            {!offer&&<Price value={c.price} />}
            <button onClick={show} aria-label={'Xem chi tiết ' + c.title}>
              Xem chi tiết →
            </button>
          </div>
        ) : (
          children
        )}
      </section>
    </div>
  );
}
function TuitionField({value,min,max,upper,update}:{value:number;min:number;max:number;upper:boolean;update:(price:number)=>void}) {
  const [draft,setDraft]=useState<string|null>(null);
  return <span>
    <input type="text" inputMode="numeric" autoComplete="off"
      aria-label={upper?'Học phí tối đa':'Học phí tối thiểu'}
      value={draft??value.toLocaleString('vi-VN')}
      onFocus={e=>e.currentTarget.select()}
      onChange={e=>{
        const raw=e.target.value.replace(/[^0-9]/g,'').slice(0,10);
        setDraft(raw);
        if(raw && +raw>=min && +raw<=max) update(+raw);
      }}
      onBlur={()=>{
        if(draft!==null) update(draft===''?(upper?max:min):Math.min(max,Math.max(min,+draft)));
        setDraft(null);
      }}
      onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur()}}}
    />₫
  </span>
}

export default function Catalog({ cards }: { cards: Card[] | null }) {
  const [user, setUser] = useState<Account | null>(null),
    [panel, setPanel] = useState(''),
    [search, query] = useState(''),
    [type, choose] = useState(''),
    [order, sort] = useState(0),
    [page, go] = useState(1),
    [expanded, toggle] = useState(false),
    [checks, setChecks] = useState<string[]>([]);
  const max =
    Math.ceil(
      (cards || []).reduce((m, c) => Math.max(m, c.price || 0), 1000000) /
        100000,
    ) * 100000;
  const [lo, low] = useState(0),
    [hi, high] = useState(max);
  const details = useRef<HTMLDetailsElement>(null),
    elapsed = useRef(0);
  useEffect(() => {
    fetch('/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    })
      .then(async (r) => {
        if (r.ok) setUser(await r.json());
      })
      .catch(() => {});
    function close(e: Event) {
      if (details.current && !details.current.contains(e.target as Node))
        details.current.open = false;
    }
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);
  const student = !!user?.roles.includes('student');
  function open(n: string) {
    if (['login', 'register', 'settings'].includes(n)) location.assign('/' + n);
    else setPanel(n);
  }
  const types = [
    ...new Map(cards?.map((c) => [c.exam_type.code, c.exam_type.name])),
  ];
  const offers=useOffers();
  const filtered = (cards || []).map(c=>({...c,price:offers.get(c.id)?.amount??c.price})).filter((c) => {
    if (type && type !== c.exam_type.code) return false;
    if (!c.title.toLowerCase().includes(search.trim().toLowerCase()))
      return false;
    const p = c.price,
      n = c._count.lessions;
    if (p === null ? lo > 0 || hi < max : p < lo || p > hi) return false;
    const values = [
      [c.level],
      p === null ? [] : [!p ? 1 : p < 500000 ? 2 : p < 750000 ? 3 : 4],
      c.skills.map((s) => skills.indexOf(s) + 1),
      [n < 30 ? 1 : n <= 40 ? 2 : 3],
    ];
    return values.every(
      (nums, i) =>
        !checks.some((k) => k.startsWith(i + ':')) ||
        nums.some((v) => checks.includes(i + ':' + v)),
    );
  });
  if (order > 2)
    filtered.sort(
      (a, b) => a.title.localeCompare(b.title, 'vi') * (order === 3 ? 1 : -1),
    );
  else if (order)
    filtered.sort((a, b) =>
      a.price === null
        ? Number(b.price !== null)
        : b.price === null
          ? -1
          : (a.price - b.price) * (order === 1 ? 1 : -1),
    );
  const pages = Math.ceil(filtered.length / 6);
  return (
    <div id={student ? 'student' : undefined}>
      <Header open={open} user={user} catalog />
      <main className="wrap" id="catalog">
        <a href="/">Trang chủ</a>　›　Khóa học
        <div className="hero6">
          <h1>
            Khám phá <em>khóa học</em>
          </h1>
          Chọn khóa học phù hợp với trình độ và mục tiêu của bạn.
          <form
            className="find6"
            onSubmit={(e) => {
              e.preventDefault();
              go(1);
            }}
          >
            <Mark d="M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6" />
            <input
              type="search"
              placeholder="Tìm tên khóa học..."
              aria-label="Tên khóa học"
              value={search}
              onChange={(e) => {
                query(e.target.value);
                go(1);
              }}
            />
            <button className="green6">Tìm kiếm</button>
          </form>
        </div>
        <div className="bar6">
          <div className="tabs6" id="types6">
            {[['', 'Tất cả'], ...types].map(([v, label]) => (
              <button
                key={v}
                className={type === v ? 'on6' : ''}
                aria-pressed={type === v}
                onClick={() => {
                  choose(v);
                  go(1);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="tabs6">
            <button
              id="open6"
              aria-expanded={expanded}
              onClick={() => toggle(!expanded)}
            >
              {filter} Bộ lọc
            </button>
            <details
              ref={details}
              onKeyDown={(e) => {
                if (e.key === 'Escape') e.currentTarget.open = false;
              }}
            >
              <summary>
                <Mark d="M3 6h11M3 12h8M3 18h5M18 5v14m-4-4 4 4 4-4" />
                {sorts[order]}
                {down}
              </summary>
              <div>
                {sorts.map((s, i) => (
                  <button
                    key={s}
                    onClick={() => {
                      sort(i);
                      go(1);
                      details.current!.open = false;
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </details>
          </div>
        </div>
        <div id="layout6">
          <aside id="filters6" className={expanded ? 'show6' : ''}>
            <div className="filtertop">
              {filter} Bộ lọc
              <button
                id="clear6"
                onClick={() => {
                  choose('');
                  setChecks([]);
                  low(0);
                  high(max);
                  query('');
                  go(1);
                  sort(0);
                }}
              >
                Đặt lại
              </button>
            </div>
            {groups.map(([name, ...opts], g) => (
              <details open key={name}>
                <summary>
                  {name}
                  {down}
                </summary>
                {g === 1 && (
                  <>
                    <div className="tuition6">
                      <TuitionField value={lo} min={0} max={hi} upper={false} update={v=>{low(v);go(1)}}/>
                      –
                      <TuitionField value={hi} min={lo} max={max} upper update={v=>{high(v);go(1)}}/>
                    </div>
                    <div
                      className="track6"
                      style={
                        {
                          '--lo': (100 * lo) / max + '%',
                          '--hi': (100 * hi) / max + '%',
                        } as CSSProperties
                      }
                    >
                      {[lo, hi].map((v, i) => (
                        <input
                          key={i}
                          type="range"
                          min={0}
                          max={max}
                          step={1}
                          value={v}
                          aria-label={i ? 'Giá cao nhất' : 'Giá thấp nhất'}
                          aria-valuetext={money(v)}
                          style={{ zIndex: !i && hi === max ? 2 : 1 }}
                          onChange={(e) => {
                            const x = +e.target.value;
                            i ? high(Math.max(x, lo)) : low(Math.min(x, hi));
                            go(1);
                          }}
                        />
                      ))}
                    </div>
                  </>
                )}
                {opts.map((v, j) => {
                  const k = g + ':' + (j + 1);
                  return (
                    <label key={k}>
                      <input
                        type="checkbox"
                        checked={checks.includes(k)}
                        onChange={(e) => {
                          setChecks(
                            e.target.checked
                              ? [...checks, k]
                              : checks.filter((x) => x !== k),
                          );
                          go(1);
                        }}
                      />
                      {g === 0 ? <Level level={j + 1} /> : v}
                    </label>
                  );
                })}
              </details>
            ))}
          </aside>
          <div>
            <h2 id="count6" aria-live="polite">
              {!cards
                ? 'Không tải được khóa học'
                : !cards.length
                  ? 'Chưa có khóa học được xuất bản'
                  : filtered.length
                    ? filtered.length + ' khóa học'
                    : 'Không tìm thấy khóa học phù hợp'}
            </h2>
            {!cards && (
              <button className="green6" onClick={() => location.reload()}>
                Thử lại
              </button>
            )}
            <div id="list6">
              {filtered.slice((page - 1) * 6, page * 6).map((c) => (
                <Tile
                  key={c.id}
                  card={c}
                  badge={<DiscountBadge offer={offers.get(c.id)} />}
                  offer={offers.has(c.id) ? <SalePrice compact offer={offers.get(c.id)!} /> : null}
                  show={() =>
                    location.assign('/courses/' + encodeURIComponent(c.slug))
                  }
                />
              ))}
            </div>
            <div className="pages6">
              {pages > 1 &&
                Array.from({ length: pages }, (_, i) => i + 1)
                  .filter(
                    (i) => i === 1 || i === pages || Math.abs(page - i) <= 2,
                  )
                  .map((i) => (
                    <button
                      key={i}
                      className={page === i ? 'on6' : ''}
                      onClick={() => {
                        go(i);
                        document
                          .getElementById('count6')
                          ?.scrollIntoView({ block: 'center' });
                      }}
                    >
                      {i}
                    </button>
                  ))}
            </div>
          </div>
        </div>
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
