import { useEffect, useRef, useState, type ReactNode } from 'react';
import { request, type Account, type Lesson, type HomeData } from './client';

type Card = { id: string; front: string; back: string };
type Detail = Lesson & { content_md: string; media: { kind: string } | null };
type Entry = {
  id: string;
  title: string;
  description?: string;
  total_questions?: number;
  duration_seconds?: number;
};
type Props = {
  elapsed: { current: number };
  name: string;
  account: Account;
  data?: HomeData;
  open: (name: string) => void;
  refresh: () => Promise<void>;
};
export function StudentDialog({
  elapsed,
  name,
  account,
  data,
  open,
  refresh,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, id, lessonId] = name.split(':');
  const course = data?.recent_courses.find((c) => c.course_id === id);
  const result = data?.history.find((h) => h.id === id);
  const [busy, setBusy] = useState(false),
    [error, warn] = useState(''),
    [message, notify] = useState('');
  const [lessons, setLessons] = useState<Lesson[]>(),
    [lesson, showLesson] = useState<Detail>(),
    [media, url] = useState('');
  const [more, setMore] = useState(false);
  const [entries, showEntries] = useState<Entry[]>(),
    [entry, select] = useState<Entry>();
  const [cards, showCards] = useState<Card[]>(),
    [back, flip] = useState(false);
  const card = cards?.[0];
  const path = 'courses/' + id + '/lessons',
    lessonPath = path + '/' + lessonId;
  const close = () => open('');
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    warn('');
    try {
      await action();
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    let active = true;
    async function load() {
      if (mode === 'mine') {
        const page = await request<{
          data: { course: Entry }[];
          meta: { hasNextPage: boolean };
        }>('enrollments?limit=20&page=' + id);
        showEntries(page.data.map((row) => row.course));
        setMore(page.meta.hasNextPage);
      }
      if (mode === 'course') setLessons(await request<Lesson[]>(path));
      if (mode === 'lesson') {
        const content = await request<Detail>(lessonPath);
        if (!active) return;
        showLesson(content);
        await request(lessonPath + '/view', 'PUT');
        void refresh();
        if (content.media)
          url((await request<{ url: string }>(lessonPath + '/media-url')).url);
      }
      if (mode === 'explore' || mode === 'exam')
        showEntries(
          (
            await request<{ data: Entry[] }>(
              mode === 'exam' ? 'tests?limit=50' : 'courses?limit=50',
            )
          ).data,
        );
      if (mode === 'flash') showCards(await request<Card[]>('flashcards/due'));
    }
    load().catch((e) => warn(e.message));
    return () => {
      active = false;
    };
  }, [mode, path, lessonPath, refresh, id]);
  const tracking = lesson?.id || card?.id;
  useEffect(() => {
    if (!tracking) return;
    let previous = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      if (!document.hidden && document.hasFocus())
        elapsed.current += Math.min(1000, now - previous);
      previous = now;
      if (elapsed.current >= 60000) {
        elapsed.current = 0;
        request(
          'me/dashboard/minute',
          'POST',
          mode === 'lesson' ? { lessonId: tracking } : { cardId: tracking },
        )
          .then(() => refresh())
          .catch(() => warn('Chưa ghi nhận được phút học này.'));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [mode, tracking, refresh, elapsed]);
  const choice = (
    text: string,
    fn: () => void,
    key: string,
    selected = false,
  ) => (
    <button
      disabled={busy}
      className={'choice' + (selected ? ' selected' : '')}
      key={key}
      onClick={fn}
    >
      {text}
      <span>{selected ? '✓' : '→'}</span>
    </button>
  );
  const loading = error ? null : <p>Đang tải…</p>;
  let title = '',
    body: ReactNode;
  if (mode === 'goal') {
    title = 'Mục tiêu mỗi ngày';
    body = [15, 30, 45, 60].map((minutes) =>
      choice(
        minutes + ' phút',
        () =>
          run(async () => {
            await request('me/dashboard/goal', 'PUT', { minutes });
            await refresh();
            close();
          }),
        String(minutes),
        minutes === data?.goal,
      ),
    );
  } else if (mode === 'settings') {
    title = 'Cài đặt tài khoản';
    body = (
      <>
        <p>
          {account.displayName}
          <br />
          {account.email}
        </p>
        {account.emailVerified ? (
          <p>Email đã xác minh</p>
        ) : (
          !message && (
            <button
              className="cta"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const r = await request<{ status: string }>(
                    'me/email-verification',
                    'POST',
                  );
                  notify(
                    r.status === 'already_verified'
                      ? 'Email đã xác minh.'
                      : 'Hãy kiểm tra hộp thư để xác minh email.',
                  );
                })
              }
            >
              Gửi email xác minh
            </button>
          )
        )}
      </>
    );
  } else if (mode === 'verify') {
    title = 'Tra cứu giấy xác nhận';
    body = (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const code = String(new FormData(e.currentTarget).get('code')).trim();
          notify('');
          void run(async () => {
            const item = await request<{
              valid: boolean;
              recipient_name: string;
              course_title: string;
            }>('credentials/verify/' + code);
            notify(
              item.valid
                ? item.recipient_name + ' · ' + item.course_title
                : 'Giấy xác nhận không hợp lệ.',
            );
          });
        }}
      >
        <input
          name="code"
          placeholder="Mã tra cứu"
          aria-label="Mã tra cứu"
          required
        />
        <button disabled={busy} className="cta">
          Tra cứu
        </button>
      </form>
    );
  } else if (mode === 'result' && result) {
    title = result.title;
    body = (
      <>
        <p>
          {new Date(result.date).toLocaleString('vi-VN', {
            timeZone: 'Asia/Ho_Chi_Minh',
          })}{' '}
          · {Math.ceil(result.seconds / 60)} phút
        </p>
        <h3>
          {result.score === null
            ? 'Chờ chấm điểm'
            : 'Điểm tổng: ' + result.score}
        </h3>
        <a href={`/attempts/${result.id}/result`}>Xem kết quả chi tiết →</a>
        <button className="cta" onClick={() => open('exam')}>
          Thư viện đề thi
        </button>
      </>
    );
  } else if (mode === 'course') {
    title = course?.title || 'Danh sách bài học';
    body = !lessons ? (
      loading
    ) : lessons.length ? (
      lessons.map((l) =>
        choice(
          'Bài ' + l.position + ' · ' + l.title,
          () => open('lesson:' + id + ':' + l.id),
          l.id,
        ),
      )
    ) : (
      <p>Khóa học chưa có bài học.</p>
    );
  } else if (mode === 'lesson') {
    title = lesson?.title || 'Bài học';
    body = lesson ? (
      <>
        {media &&
          (lesson.media?.kind === 'image' ? (
            <img src={media} alt={lesson.title} />
          ) : lesson.media?.kind === 'video' ? (
            <video src={media} controls />
          ) : (
            <audio src={media} controls />
          ))}
        <p className="reader">{lesson.content_md}</p>
        <button
          className="cta"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await request(lessonPath + '/complete', 'PUT');
              await refresh();
              close();
            })
          }
        >
          Hoàn thành bài học
        </button>
      </>
    ) : (
      loading
    );
  } else if (mode === 'mine') {
    title = 'Khóa học của tôi';
    body = entries ? (
      <>
        {entries.map((e) =>
          choice(e.title, () => open('course:' + e.id), e.id),
        )}
        {Number(id) > 1 &&
          choice('Trang trước', () => open('mine:' + (Number(id) - 1)), 'prev')}
        {more &&
          choice('Trang sau', () => open('mine:' + (Number(id) + 1)), 'next')}
      </>
    ) : (
      loading
    );
  } else if (mode === 'explore' || mode === 'exam') {
    const exam = mode === 'exam';
    title = entry?.title || (exam ? 'Thư viện đề thi' : 'Khám phá khóa học');
    const enrolled = data?.recent_courses.some(
      (c) => c.course_id === entry?.id,
    );
    body = entry ? (
      <>
        {exam ? (
          <p>
            {entry.total_questions} câu ·{' '}
            {Math.ceil((entry.duration_seconds || 0) / 60)} phút
          </p>
        ) : (
          <>
            <p>{entry.description}</p>
            <button
              className="cta"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  if (!enrolled) {
                    await request('enrollments', 'POST', {
                      courseId: entry.id,
                    });
                    await refresh();
                  }
                  open('course:' + entry.id);
                })
              }
            >
              {enrolled ? 'Xem bài học' : 'Ghi danh'}
            </button>
          </>
        )}
        {choice('Quay lại danh sách', () => select(undefined), 'back')}
      </>
    ) : !entries ? (
      loading
    ) : entries.length ? (
      entries.map((e) => choice(e.title, () => select(e), e.id))
    ) : (
      <p>
        {exam
          ? 'Chưa có đề thi được xuất bản.'
          : 'Chưa có khóa học được xuất bản.'}
      </p>
    );
  } else if (mode === 'flash') {
    title = 'Ôn từ vựng';
    body = !cards ? (
      loading
    ) : card ? (
      <>
        <button className="flash" onClick={() => flip(!back)}>
          {back ? card.back : card.front}
          <small>Nhấn để lật thẻ</small>
        </button>
        {back &&
          ['again', 'hard', 'good', 'easy'].map((rating, i) =>
            choice(
              ['Ôn lại', 'Khó', 'Nhớ được', 'Dễ'][i],
              () =>
                run(async () => {
                  await request('flashcards/' + card.id + '/review', 'POST', {
                    rating,
                    clientRequestId: crypto.randomUUID(),
                  });
                  flip(false);
                  showCards(cards.slice(1));
                  await refresh();
                }),
              rating,
            ),
          )}
      </>
    ) : (
      <>
        <p>
          {data?.due ? 'Đã ôn xong nhóm thẻ này.' : 'Không còn thẻ đến hạn.'}
        </p>
        {!!data?.due &&
          choice(
            'Ôn nhóm tiếp theo',
            () =>
              run(async () =>
                showCards(await request<Card[]>('flashcards/due')),
              ),
            'more',
          )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const values = Object.fromEntries(new FormData(e.currentTarget));
            void run(async () => {
              await request('flashcards', 'POST', values);
              showCards(await request<Card[]>('flashcards/due'));
              await refresh();
            });
          }}
        >
          <input
            name="front"
            aria-label="Mặt trước"
            placeholder="Từ tiếng Anh"
            required
          />
          <input
            name="back"
            aria-label="Mặt sau"
            placeholder="Nghĩa tiếng Việt"
            required
          />
          <button className="cta" disabled={busy}>
            Thêm thẻ
          </button>
        </form>
      </>
    );
  }
  return (
    <dialog
      className="student-dialog"
      ref={dialog}
      onClose={close}
      aria-label={title}
    >
      <button className="close" aria-label="Đóng" onClick={close}>
        ×
      </button>
      <h2>{title}</h2>
      {body}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </dialog>
  );
}
