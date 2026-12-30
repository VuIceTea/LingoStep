import { useState } from 'react';
import { request } from '../student/client';
import { icon } from '../tests/icons';
export type Card = {
  image_id?:string|null;audio_id?:string|null;
  id: string;
  deck_id: string | null;
  front: string;
  back: string;
  phonetic: string | null;
  part_of_speech: string | null;
  example: string | null;
  interval_days: number;
  created_at?: string;
  due_at: string;
  last_reviewed_at: string | null;
};
export function CardFields({ card }: { card?: Card }) {
  return (
    <>
      <label>
        Từ hoặc cụm từ
        <input
          name="front"
          defaultValue={card?.front}
          required
          maxLength={10000}
          pattern=".*\S.*"
          placeholder="deadline"
        />
      </label>
      <div className="fields14">
        <label>
          Phiên âm IPA
          <input
            name="phonetic"
            defaultValue={card?.phonetic || ''}
            maxLength={150}
            placeholder="/ˈded.laɪn/"
          />
        </label>
        <label>
          Từ loại
          <input
            name="part_of_speech"
            list="pos14"
            defaultValue={card?.part_of_speech || ''}
            maxLength={80}
            placeholder="Danh từ"
          />
        </label>
      </div>
      <datalist id="pos14">
        {[
          'Danh từ',
          'Động từ',
          'Tính từ',
          'Trạng từ',
          'Giới từ',
          'Đại từ',
          'Liên từ',
          'Thán từ',
          'Cụm động từ',
          'Cụm từ',
        ].map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
      <label>
        Nghĩa tiếng Việt
        <textarea
          name="back"
          required
          maxLength={10000}
          defaultValue={card?.back}
          placeholder="Hạn chót"
        />
      </label>
      <label>
        Ví dụ
        <textarea
          name="example"
          maxLength={1000}
          defaultValue={card?.example || ''}
          placeholder="The deadline is Friday."
        />
      </label>
    </>
  );
}
export function Study({
  name,
  cards,
  edit,
  now,
  busy,
  run,
  update,
}: {
  name: string;
  cards: Card[];
  edit: (c: Card) => void;
  now: number;
  busy: boolean;
  run: (f: () => Promise<void>) => Promise<void>;
  update: () => Promise<void>;
}) {
  const [index, next] = useState(0),
    [back, flip] = useState(false),
    [known, remember] = useState(0),
    c = cards[index];
  if (!c)
    return (
      <>
        <h2>Hoàn thành lượt học</h2>
        <p>
          Đã xem {cards.length} thẻ · Đánh dấu đã nhớ {known} thẻ
        </p>
      </>
    );
  const due = Date.parse(c.due_at) <= now;
  async function advance(rating?: string) {
    if (rating) {
      await request('flashcards/' + c.id + '/review', 'POST', {
        rating,
        clientRequestId: crypto.randomUUID(),
      });
      if (rating === 'good') remember((v) => v + 1);
    }
    flip(false);
    next(index + 1);
    if (rating) await update();
  }
  return (
    <>
      <div className="line9">
        <small>
          {index + 1} / {cards.length} thẻ
        </small>
        <button className="edit14" disabled={busy} onClick={() => edit(c)}>
          {icon('write')} Sửa thẻ
        </button>
      </div>
      <h2>{name}</h2>
      <button
        type="button"
        id="flip14"
        key={c.id}
        aria-label={
          (back ? 'Xem từ' : 'Xem nghĩa') + ' · ' + (back ? c.back : c.front)
        }
        aria-pressed={back}
        onClick={() => flip(!back)}
      >
        <span className="rotor14">
          <span className="face14" aria-hidden={back}>
            {c.part_of_speech && (
              <span className="pos14">{c.part_of_speech}</span>
            )}
            {c.image_id&&<img src={"/api/auth/flashcard-media?id="+c.image_id} alt="" style={{maxWidth:"75%",height:76,objectFit:"contain"}}/>}<strong lang="en">{c.front}</strong>
            {c.phonetic && <span className="ipa14">{c.phonetic}</span>}
            <small>{icon('history')} Nhấn để lật thẻ</small>
          </span>
          <span className="face14 reverse14" aria-hidden={!back}>
            <small>
              {c.front} {c.part_of_speech && ' · ' + c.part_of_speech}
            </small>
            <strong>{c.back}</strong>
            {c.example && <span lang="en">{c.example}</span>}
            <small>{icon('history')} Lật lại</small>
          </span>
        </span>
      </button>
      {c.audio_id&&<audio key={c.audio_id} controls src={"/api/auth/flashcard-media?id="+c.audio_id}/>}
      {back &&
        (due ? (
          <div className="line9">
            <button
              className="green6 again14"
              disabled={busy}
              onClick={() => run(() => advance('again'))}
            >
              Chưa nhớ
            </button>
            <button
              className="green6"
              id="known14"
              disabled={busy}
              onClick={() => run(() => advance('good'))}
            >
              Đã nhớ ✓
            </button>
          </div>
        ) : (
          <>
            <small>Chưa đến hạn · Xem lại không đổi lịch ôn.</small>
            <button className="green6" onClick={() => run(() => advance())}>
              Tiếp tục →
            </button>
          </>
        ))}
    </>
  );
}
