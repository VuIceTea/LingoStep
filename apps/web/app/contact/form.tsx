'use client';
import { useState, type FormEvent } from 'react';
import './form.css';
export const topics = [
  'Góp ý website',
  'Tư vấn khóa học',
  'Hợp tác',
  'Báo lỗi',
  'Khác',
];
export default function ContactForm() {
  const [busy, lock] = useState(false),
    [notice, say] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      data = Object.fromEntries(new FormData(form));
    lock(true);
    say('');
    try {
      const r = await fetch('/api/auth/contacts?public=1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (r.status === 429)
        return say('Bạn vui lòng chờ một phút trước khi gửi lại.');
      if (!r.ok) throw Error();
      form.reset();
      say(
        'Cảm ơn bạn! LingoStep đã nhận được liên hệ và sẽ phản hồi qua email.',
      );
    } catch {
      say('Chưa gửi được. Vui lòng kiểm tra thông tin và thử lại.');
    } finally {
      lock(false);
    }
  }
  return (
    <main id="contact47">
      <h1>Liên hệ và góp ý</h1>
      <p>Gửi thắc mắc hoặc đề xuất của bạn. LingoStep sẽ phản hồi qua email.</p>
      <form onSubmit={submit}>
        <label>
          Họ và tên
          <input name="name" autoComplete="name" maxLength={100} required />
        </label>
        <label>
          Email nhận phản hồi
          <input
            name="email"
            autoComplete="email"
            type="email"
            maxLength={254}
            required
          />
        </label>
        <label>
          Chủ đề
          <select name="topic">
            {topics.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          Tiêu đề
          <input name="title" required maxLength={160} />
        </label>
        <label>
          Nội dung
          <textarea
            name="body"
            required
            rows={6}
            maxLength={2000}
            placeholder="Bạn muốn chia sẻ điều gì với LingoStep?"
          />
        </label>
        <p role="status">{notice}</p>
        <button disabled={busy} className="cta">
          {busy ? 'Đang gửi…' : 'Gửi liên hệ'}
        </button>
      </form>
    </main>
  );
}
