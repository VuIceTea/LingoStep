'use client';
import { useState, useEffect } from 'react';
import './course-reviews.css';
type Review = {
  id: number;
  stars: number;
  name: string;
  body: string;
  reply: string | null;
  created: string;
};
export default function CourseReviews({
  id,
  allowed,
}: {
  id: string;
  allowed: boolean;
}) {
  const [rows, set] = useState<Review[]>(),
    [stars, rate] = useState(0),
    [body, write] = useState(''),
    [notice, say] = useState(''),
    [done, finish] = useState(false),
    [busy, lock] = useState(false),
    [failed, fail] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    fetch('/api/auth/reviews?course=' + id, { signal: c.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(set)
      .catch(() => {
        if (!c.signal.aborted) fail(true);
      });
    return () => c.abort();
  }, [id]);
  async function submit() {
    lock(true);
    try {
      const r = await fetch('/api/auth/reviews?student=1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: id, stars, body }),
      });
      if (r.status === 409) {
        finish(true);
        say('Bạn đã đánh giá khóa học này.');
        return;
      }
      if (!r.ok) throw Error();
      finish(true);
      say('Cảm ơn bạn! Nhận xét đang chờ kiểm duyệt.');
    } catch {
      say('Chưa gửi được đánh giá. Vui lòng thử lại.');
    } finally {
      lock(false);
    }
  }
  return (
    <section className="box7" id="feedback46">
      <h2>Đánh giá khóa học</h2>
      {rows && rows.length > 0 && (
        <p>
          <strong>
            ★{' '}
            {(
              rows.reduce((s, r) => s + r.stars, 0) / rows.length
            ).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}{' '}
            / 5
          </strong>{' '}
          · {rows.length} đánh giá
        </p>
      )}
      {allowed && !done && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div aria-label="Chọn số sao">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                aria-label={n + ' sao'}
                aria-pressed={n === stars}
                onClick={() => rate(n)}
              >
                {n <= stars ? '★' : '☆'}
              </button>
            ))}
          </div>
          <textarea
            maxLength={1500}
            rows={3}
            required
            aria-label="Nhận xét"
            placeholder="Chia sẻ trải nghiệm học của bạn…"
            value={body}
            onChange={(e) => write(e.target.value)}
          />
          <button type="submit" disabled={busy || !stars || !body.trim()}>
            Gửi đánh giá
          </button>
        </form>
      )}
      <p role="status">{notice}</p>
      {failed ? (
        <p>Chưa tải được đánh giá.</p>
      ) : rows?.length === 0 ? (
        <p>Chưa có đánh giá công khai.</p>
      ) : (
        rows?.map((x) => (
          <article key={x.id}>
            <b>{x.name}</b> · <strong>{'★'.repeat(x.stars)}</strong> ·{' '}
            {new Date(x.created).toLocaleDateString('vi-VN')}
            <p>{x.body}</p>
            {x.reply && (
              <blockquote>
                <b>LingoStep</b>
                <br />
                {x.reply}
              </blockquote>
            )}
          </article>
        ))
      )}
    </section>
  );
}
