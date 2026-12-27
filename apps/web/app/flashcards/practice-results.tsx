import { useEffect, useState, type ReactNode } from 'react';
import { request } from '../student/client';
import './practice-results.css';

type Session = {
  id: string;
  created_at: string;
  total: number;
  mode: string;
  answers: {
    position: number;
    front: string;
    back: string;
    answer: string;
    correct: boolean;
  }[];
};
type History = { items: Session[]; more: boolean };
type Accuracy = {
  word: string;
  attempts: number;
  correct: number;
  accuracy: number;
};

export function PracticeTabs({
  children,
  history = false,
}: {
  children: ReactNode;
  history?: boolean;
}) {
  const [practice, choose] = useState(false);
  useEffect(() => {
    choose(location.hash === '#practice');
  }, []);
  return (
    <>
      <div className="practiceTabs">
        <button
          aria-pressed={!practice}
          className={!practice ? 'active' : ''}
          onClick={() => {
            choose(false);
            window.history.replaceState(
              null,
              '',
              location.pathname + location.search,
            );
          }}
        >
          Ôn tập
        </button>
        <button
          aria-pressed={practice}
          className={practice ? 'active' : ''}
          onClick={() => {
            choose(true);
            window.history.replaceState(null, '', '#practice');
          }}
        >
          Luyện tập
        </button>
      </div>
      {practice ? <PracticeResults history={history} /> : children}
    </>
  );
}

function PracticeResults({ history }: { history: boolean }) {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<History | Accuracy[]>();
  const [error, warn] = useState('');
  const [retry, refresh] = useState(0);
  const [query, search] = useState('');
  const [limit, show] = useState(30);
  useEffect(() => {
    let active = true;
    const path = history ? 'history?page=' + page : 'accuracy';
    request<History | Accuracy[]>('flashcards/practice/' + path)
      .then((data) => {
        if (active) setResult(data);
      })
      .catch((e) => {
        if (active) warn(e.message);
      });
    return () => {
      active = false;
    };
  }, [history, page, retry]);
  function go(n: number) {
    setResult(undefined);
    setPage(n);
  }
  if (error)
    return (
      <p role="alert">
        {error}{' '}
        <button
          onClick={() => {
            warn('');
            refresh((n) => n + 1);
          }}
        >
          Thử lại
        </button>
      </p>
    );
  if (!result) return <p>Đang tải kết quả…</p>;
  const words = Array.isArray(result)
    ? result.filter((row) => row.word.includes(query.trim().toLowerCase()))
    : [];
  return (
    <article className="practiceResults">
      <div className="row">
        <h2>{history ? 'Lịch sử luyện tập' : 'Độ chính xác theo từ'}</h2>
        <a
          href={
            history
              ? '/flashcards/stats#practice'
              : '/flashcards/history#practice'
          }
        >
          {history ? 'Thống kê theo từ' : 'Lịch sử làm bài'} →
        </a>
      </div>
      {Array.isArray(result) ? (
        <>
          <small>Tất cả lượt luyện tập · Ưu tiên từ có độ chính xác thấp</small>
          <input
            placeholder="Tìm từ tiếng Anh…"
            aria-label="Tìm từ tiếng Anh"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              show(30);
            }}
          />
          {!words.length && (
            <p>
              {query
                ? 'Không tìm thấy từ phù hợp.'
                : 'Chưa có dữ liệu luyện tập.'}
            </p>
          )}
          {words.slice(0, limit).map((row) => (
            <div key={row.word} className="wordAccuracy">
              <b>{row.word}</b>
              <small>
                {row.correct}/{row.attempts} đúng
              </small>
              <progress aria-label={row.word} max={100} value={row.accuracy} />
              <b>{row.accuracy}%</b>
            </div>
          ))}
          {words.length > limit && (
            <button onClick={() => show(limit + 30)}>Xem thêm</button>
          )}
        </>
      ) : (
        <>
          {!result.items.length && <p>Chưa có lượt luyện tập.</p>}
          {result.items.map((s) => {
            const correct = s.answers.filter((a) => a.correct).length;
            const done = s.answers.length === s.total;
            return (
              <details key={s.id}>
                <summary>
                  <b>{s.mode === 'typing' ? 'Nhập từ' : 'Chọn nghĩa'}</b> ·{' '}
                  {new Date(s.created_at).toLocaleString('vi-VN', {
                    timeZone: 'Asia/Ho_Chi_Minh',
                  })}
                  <small>
                    {done
                      ? 'Hoàn thành'
                      : 'Đã làm ' +
                        s.answers.length +
                        '/' +
                        s.total +
                        ' câu'}{' '}
                    · Đúng {correct}/{s.answers.length} (
                    {Math.round((correct / s.answers.length) * 100)}%)
                  </small>
                </summary>
                {s.answers.map((a) => (
                  <div key={a.position} className="answer29">
                    <b>
                      {a.position}. {a.front} · {a.back}
                    </b>
                    <div style={{ color: a.correct ? '#00654f' : '#a3342b' }}>
                      {a.correct ? '✓ Đúng' : '× Sai'} · Bạn chọn hoặc nhập “
                      {a.answer}”
                    </div>
                  </div>
                ))}
              </details>
            );
          })}
          {(page > 1 || result.more) && (
            <div className="row">
              <button disabled={page === 1} onClick={() => go(page - 1)}>
                Trang trước
              </button>
              {page}
              <button disabled={!result.more} onClick={() => go(page + 1)}>
                Trang sau
              </button>
            </div>
          )}
        </>
      )}
      <a className="go" href="/flashcards/weak">Luyện tập từ vựng yếu →</a>
      <a className="go" href="/flashcards/practice">
        Luyện tập ngay →
      </a>
    </article>
  );
}
