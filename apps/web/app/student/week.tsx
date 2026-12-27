import type { HomeData } from './client';
import { Icon, Fire } from './icons';
export function Week({ data, edit }: { data: HomeData; edit: () => void }) {
  const today = new Date(data.today),
    offset = (today.getUTCDay() + 6) % 7,
    pct = Math.min(100, Math.floor((data.minutes * 100) / data.goal));
  return (
    <section className="streak box">
      <div className="fire">
        <Fire />
        <div>
          <h2>{data.streak} ngày liên tiếp</h2>
          <p>
            {data.days.includes(data.today)
              ? 'Bạn đang giữ nhịp rất tốt!'
              : data.streak
                ? 'Học hôm nay để giữ chuỗi nhé!'
                : 'Bắt đầu chuỗi học hôm nay!'}
          </p>
        </div>
      </div>
      <div className="week">
        {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((t, i) => {
          const date = new Date(today.getTime() + (i - offset) * 86400000),
            active = data.days.includes(date.toISOString().slice(0, 10));
          return (
            <div
              key={t}
              className={(active ? 'past ' : '') + (i === offset ? 'now' : '')}
            >
              {t}
              <span>
                {active ? <Icon name="check" size={18} /> : date.getUTCDate()}
              </span>
            </div>
          );
        })}
      </div>
      <div className="goal">
        <strong>Mục tiêu hôm nay</strong>
        <button onClick={edit} aria-label="Đổi mục tiêu">
          <Icon name="edit" size={16} />
        </button>
      </div>
      <div className="meter">
        <i style={{ width: pct + '%' }} />
      </div>
      <div className="goaltext">
        <span>
          {data.minutes} / {data.goal} phút
        </span>
        <b>{pct === 100 ? 'Đã đạt mục tiêu' : pct + '%'}</b>
      </div>
    </section>
  );
}
