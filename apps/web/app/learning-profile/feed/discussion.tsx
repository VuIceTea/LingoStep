import { useEffect, useRef, useState } from 'react';
import { request } from '../../student/client';
import { info, type Badge } from '../../flashcards/medal';
import './discussion.css';

type Entry = {
  id: string;
  name: string;
  body: string;
  createdAt: string;
  mine: boolean;
  owner: boolean;
  parent: { name: string; body: string } | null;
};
type Thread = {
  event: { name: string; kind: string; label: string };
  items: Entry[];
  total: number;
};

function caption({ kind, label, name }: Thread['event'], key: string) {
  const description =
    kind === 'badge' && Object.hasOwn(info, label)
      ? info[label as Badge['code']].title
      : kind === 'level'
        ? 'Cấp ' + label
        : kind === 'course'
          ? label
          : label +
            (key.startsWith('cards:')
              ? ' thẻ đã ôn'
              : key.startsWith('tests:')
                ? ' lượt thi'
                : ' XP');
  return name + ' · ' + description;
}

export function LinkedDiscussion() {
  const [hash, setHash] = useState('');
  useEffect(() => {
    const sync = () => setHash(location.hash);
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  useEffect(() => {
    if (hash) document.getElementById('discussion46')?.scrollIntoView();
  }, [hash]);
  const match = hash.match(
    /^#discussion\/([a-f0-9-]{36})\/((?:badge|level|course|cards|tests|xp):[a-z0-9-]+)$/,
  );
  if (!match) return null;
  return (
    <article id="discussion46">
      <button
        className="close46"
        onClick={() => {
          history.replaceState(null, '', location.pathname + location.search);
          setHash('');
        }}
      >
        Đóng ×
      </button>
      <h2>Thảo luận</h2>
      <Discussion key={hash} owner={match[1]} eventKey={match[2]} linked />
    </article>
  );
}

export function Discussion({
  owner,
  eventKey,
  linked = false,
}: {
  owner: string;
  eventKey: string;
  linked?: boolean;
}) {
  const [thread, show] = useState<Thread>();
  const [page, go] = useState(1);
  const [version, reload] = useState(0);
  const [body, write] = useState('');
  const [reply, answer] = useState<Entry>();
  const [busy, lock] = useState(false);
  const [error, warn] = useState('');
  const [failed, fail] = useState('');
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let timer: number | undefined;
    function refresh() {
      if (document.hidden || timer !== undefined) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        reload((v) => v + 1);
      }, 250);
    }
    window.addEventListener('feed-changed', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('feed-changed', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  useEffect(() => {
    let live = true;
    request<Thread>(
      'me/feed/comments?owner=' + owner + '&key=' + eventKey + '&page=' + page,
    )
      .then((result) => {
        if (live) {
          show(result);
          fail('');
        }
      })
      .catch((e) => {
        if (live) {
          show(undefined);
          fail(e.message);
        }
      });
    return () => {
      live = false;
    };
  }, [owner, eventKey, page, version]);

  async function send() {
    if (!body.trim() || busy) return;
    lock(true);
    warn('');
    try {
      await request('me/feed/comments', 'POST', {
        owner,
        key: eventKey,
        body: body.trim(),
        parentId: reply?.id,
      });
      write('');
      answer(undefined);
      go(1);
      reload((v) => v + 1);
      window.dispatchEvent(new Event('feed-changed'));
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Không gửi được bình luận.');
    } finally {
      lock(false);
    }
  }

  if (failed)
    return (
      <p role="alert">
        {failed} <button onClick={() => reload((v) => v + 1)}>Thử lại</button>
      </p>
    );
  if (!thread) return <p role="status">Đang tải bình luận…</p>;
  return (
    <section className="thread46">
      {linked && <h3>{caption(thread.event, eventKey)}</h3>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        {reply && (
          <div className="line46">
            Trả lời {reply.name}
            <button
              type="button"
              disabled={busy}
              onClick={() => answer(undefined)}
            >
              Hủy
            </button>
          </div>
        )}
        <textarea
          ref={input}
          aria-label="Nội dung bình luận"
          placeholder={reply ? 'Viết câu trả lời…' : 'Viết bình luận…'}
          value={body}
          maxLength={1000}
          disabled={busy}
          rows={2}
          onChange={(e) => write(e.target.value)}
        />
        <div className="line46">
          <small>{body.length}/1.000</small>
          <button className="send46" disabled={busy || !body.trim()}>
            {busy ? 'Đang gửi…' : reply ? 'Gửi trả lời' : 'Gửi bình luận'}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
      </form>
      <small aria-live="polite">
        {thread.total
          ? thread.total + ' bình luận · Mới nhất trước'
          : 'Chưa có bình luận.'}
      </small>
      {thread.items.map((c) => (
        <div key={c.id} className="entry46">
          <div className="line46">
            <b>
              {c.name}
              {c.mine ? ' (Bạn)' : ''}
              {c.owner ? ' · Chủ hoạt động' : ''}
            </b>
            <small>
              {new Date(c.createdAt).toLocaleString('vi-VN', {
                dateStyle: 'short',
                timeStyle: 'short',
              })}
            </small>
          </div>
          {c.parent && (
            <blockquote>
              <b>↳ {c.parent.name}</b> · {c.parent.body}
            </blockquote>
          )}
          <p>{c.body}</p>
          <button
            disabled={busy}
            onClick={() => {
              answer(c);
              input.current?.focus();
            }}
          >
            Trả lời
          </button>
        </div>
      ))}
      {thread.total > 15 && (
        <div className="line46">
          <button disabled={page <= 1} onClick={() => go(page - 1)}>
            Trước
          </button>
          {page} / {Math.ceil(thread.total / 15)}
          <button
            disabled={page * 15 >= thread.total}
            onClick={() => go(page + 1)}
          >
            Sau
          </button>
        </div>
      )}
    </section>
  );
}
