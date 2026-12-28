import { useEffect, useState } from 'react';
import { request } from '../student/client';
import './xp-history.css';

const sources = [
  ['review', 'Ôn thẻ', '#008467'],
  ['practice', 'Luyện tập', '#4777d7'],
  ['goal', 'Mục tiêu ngày', '#9660cb'],
  ['bonus', 'Nhiệm vụ', '#e78928'],
] as const;
type Day = Record<typeof sources[number][0], number> & {
  day: string; xp: number; total: number;
};
type History = { days: Day[]; today: string };
const fmt = (n: number) => n.toLocaleString('vi-VN');
const date = (day: string) => day.split('-').reverse().join('/');
const dayMs = 86400000;

export function XpHistory() {
  const [data, setData] = useState<History>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [range, setRange] = useState(30);
  const [page, setPage] = useState(0);
  useEffect(() => {
    let live = true;
    request<History>('flashcards/leaderboard/history')
      .then(result => { if (live) setData(result); })
      .catch(e => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [retry]);
  const end = Date.parse(data?.today ?? '1970-01-01');
  const start = range ? end - (range - 1) * dayMs : Date.parse(data?.days[0]?.day ?? data?.today ?? '1970-01-01');
  const days = data?.days.filter(d => Date.parse(d.day) >= start) ?? [];
  const earned = days.reduce((sum,d) => sum+d.xp,0);
  const total = data?.days.at(-1)?.total ?? 0;
  const opening = total - earned;
  const span = end - start + dayMs;
  const x = (day: string) => 600 * (Date.parse(day) - start + dayMs) / span;
  const y = (value: number) => 155 - 145 * (value - opening) / (earned || 1);
  const line = 'M0 155 ' + days.map(d => 'H' + x(d.day) + 'V' + y(d.total)).join(' ') + ' H600';
  const latest = [...days].reverse();
  return (
    <article id="xp-history">
      <div className="heading38">
        <h2>Tăng trưởng XP</h2>
        <div className="tabs35">
          {[7,30,0].map(n => <button key={n} className={range===n?'active':''}
            aria-pressed={range===n} onClick={() => { setPage(0); setRange(n); }}>
            {n ? n+' ngày' : 'Tất cả'}
          </button>)}
        </div>
      </div>
      {error ? <p role="alert">{error} <button onClick={() => { setError(''); setRetry(retry+1); }}>Thử lại</button></p>
      : !data ? <p role="status">Đang tải lịch sử XP…</p> : <>
        <div className="summary38">
          <div>
            <b>+{fmt(earned)} XP</b> · {days.length} ngày tích điểm
            <div className="graph38">
              <small>{fmt(total)}</small>
              <svg viewBox="0 0 600 165" preserveAspectRatio="none" role="img"
                aria-label={'XP tích lũy từ '+fmt(opening)+' đến '+fmt(total)}>
                <defs><linearGradient id="fill38" x2="0" y2="1">
                  <stop stopColor="#27cb98" stopOpacity=".34"/>
                  <stop offset="1" stopColor="#27cb98" stopOpacity=".03"/>
                </linearGradient></defs>
                {[10,82,155].map(v => <path key={v} d={'M0 '+v+'H600'} stroke="#cbe3dc" strokeDasharray="5 5"/>)}
                <path d={line+' V155 H0Z'} fill="url(#fill38)"/>
                <path d={line} stroke="#008467" strokeWidth="3" fill="none" vectorEffect="non-scaling-stroke"/>
                {days.map(d => <circle key={d.day} cx={x(d.day)} cy={y(d.total)} r="4" fill="#008467">
                  <title>{date(d.day)} · +{fmt(d.xp)} XP · Tổng {fmt(d.total)} XP</title>
                </circle>)}
              </svg>
              <small>{fmt(opening)}</small>
            </div>
            <div className="dates38"><small>{date(new Date(start).toISOString().slice(0,10))}</small><small>{date(data.today)}</small></div>
          </div>
          <div>
            <h3>Nguồn XP</h3>
            {sources.map(([key,label,color]) => {
              const sum = days.reduce((s,d) => s+d[key],0);
              const ratio = earned ? sum*100/earned : 0;
              return <div className="source38" key={key}>
                <span>{label}</span><b>{fmt(sum)} XP · {Math.round(ratio)}%</b>
                <div><i style={{width:ratio+'%',background:color}}/></div>
              </div>;
            })}
          </div>
        </div>
        <h3>Lịch sử nhận XP</h3>
        {!days.length && <p>Chưa nhận XP trong khoảng thời gian này.</p>}
        {latest.slice(page*5,page*5+5).map(d => <details key={d.day}>
          <summary>{date(d.day)} <b>+{fmt(d.xp)} XP</b></summary>
          {sources.map(([key,label]) => d[key]>0 && <p key={key}>{label} · +{fmt(d[key])} XP</p>)}
          <small>Tích lũy cuối ngày · {fmt(d.total)} XP</small>
        </details>)}
        {days.length>5 && <div className="pages38">
          <button disabled={!page} onClick={()=>setPage(page-1)}>Trước</button>
          {page+1} / {Math.ceil(days.length/5)}
          <button disabled={(page+1)*5>=days.length} onClick={()=>setPage(page+1)}>Sau</button>
        </div>}
      </>}
    </article>
  );
}
