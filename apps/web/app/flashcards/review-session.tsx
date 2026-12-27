'use client';

import { useRef, useState } from 'react';
import { request } from '../student/client';
import type { Card } from './study';
import './review.css';

type Rating = 'again' | 'good';

export function ReviewSession({ cards, name }: { cards: Card[]; name: string }) {
  const [queue] = useState(cards);
  const [step, setStep] = useState(0);
  const [remembered, setRemembered] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef<{ rating: Rating; clientRequestId: string } | null>(null);
  const saving = useRef(false);
  const card = queue[step];

  async function rate(rating: Rating) {
    if (!card || saving.current) return;
    saving.current = true;
    const evaluation = pending.current ?? { rating, clientRequestId: crypto.randomUUID() };
    pending.current = evaluation;
    setBusy(true);
    setError('');
    try {
      await request('flashcards/' + card.id + '/review', 'POST', evaluation);
      pending.current = null;
      if (evaluation.rating === 'good') setRemembered((count) => count + 1);
      setFlipped(false);
      setStep((index) => index + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu đánh giá.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function speak() {
    if (!card || !window.speechSynthesis) return;
    const utterance = new SpeechSynthesisUtterance(card.front);
    utterance.lang = 'en-US';
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }

  return (
    <div id="review25">
      <aside>
        <a href="/flashcards/manage">← Flashcard của tôi</a>
        <p><a href="/flashcards/stats">Thống kê tiến độ →</a></p>
        <p><a href="/flashcards/history">Lịch sử ôn tập →</a></p>
        <h2>Đến hạn hôm nay</h2>
        <p>{name}</p>
        <p>{queue.length - step} thẻ còn lại</p>
      </aside>
      <section id="session25" aria-busy={busy}>
        <div className="meta25">
          <span className="pill25">Lặp lại ngắt quãng</span>
          <span aria-live="polite">{step} / {queue.length} đã ôn</span>
        </div>
        <progress max={queue.length || 1} value={step} aria-label="Tiến độ ôn tập" />
        {card ? (
          <>
            <button id="flip25" key={card.id} aria-pressed={flipped} aria-label={flipped ? 'Xem mặt trước' : 'Xem nghĩa của từ'} onClick={() => setFlipped(!flipped)}>
              <span id="rotor25">
                <span className="face25" aria-hidden={flipped}>
                  {card.part_of_speech && <span className="pill25">{card.part_of_speech}</span>}
                  <strong lang="en">{card.front}</strong>
                  {card.phonetic && <small>{card.phonetic}</small>}
                </span>
                <span className="face25 back25" aria-hidden={!flipped}>
                  <strong>{card.back}</strong>
                  {card.example && <small lang="en">{card.example}</small>}
                </span>
              </span>
            </button>
            <div className="actions25">
              <button onClick={speak}>♪ Nghe phát âm</button>
              {busy ? <span role="status">Đang lưu…</span> : error && pending.current ? (
                <button id="good25" onClick={() => rate(pending.current!.rating)}>Thử lưu lại</button>
              ) : flipped ? (
                <>
                  <button id="again25" onClick={() => rate('again')}>Ôn lại</button>
                  <button id="good25" onClick={() => rate('good')}>Đã nhớ</button>
                </>
              ) : <button onClick={() => setFlipped(true)}>Lật thẻ</button>}
            </div>
            <p className="hint25">{flipped ? 'Chọn mức độ ghi nhớ để lên lịch ôn tiếp.' : 'Thử nhớ nghĩa trước khi lật thẻ.'}</p>
            {error && <p role="alert">{error}</p>}
          </>
        ) : (
          <div className="summary25">
            <h2>{queue.length ? 'Đã hoàn thành phiên ôn' : 'Chưa có thẻ đến hạn'}</h2>
            {queue.length > 0 && <p>{remembered} thẻ đã nhớ · {step - remembered} thẻ cần ôn lại</p>}
            <a id="restart25" href="/flashcards/manage">Về Flashcard của tôi</a>
          </div>
        )}
      </section>
    </div>
  );
}
