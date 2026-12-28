import { request } from '../student/client';
import { useRef, useState } from 'react';
import type { Card } from './study';
import './practice.css';

function normalize(value: string) {
  return value
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[’‘]/g, "'")
    .toLowerCase();
}
function choicesFor(card: Card, cards: Card[]) {
  const options = [card.back];
  const seen = new Set([normalize(card.back)]);
  const start = Math.floor(Math.random() * cards.length);
  for (let i = 0; i < cards.length && options.length < 4; i++) {
    const other = cards[(start + i) % cards.length];
    const meaning = normalize(other.back);
    if (normalize(other.front) === normalize(card.front) || seen.has(meaning))
      continue;
    seen.add(meaning);
    options.push(other.back);
  }
  const position = Math.floor(Math.random() * options.length);
  [options[0], options[position]] = [options[position], options[0]];
  return options;
}
function round(cards: Card[], pool: Card[]) {
  return {
    cards,
    sessionId: crypto.randomUUID(),
    savedCorrect: false,
    error: '',
    index: 0,
    answer: '',
    checked: false,
    missed: [] as Card[],
    choices: choicesFor(cards[0], pool),
  };
}
function speak(word: string) {
  if (!window.speechSynthesis) return;
  const voice = new SpeechSynthesisUtterance(word);
  voice.lang = 'en-US';
  speechSynthesis.cancel();
  speechSynthesis.speak(voice);
}
export function Practice({ cards, name }: { cards: Card[]; name: string }) {
  if (!cards.length)
    return (
      <p>
        Chưa có thẻ để luyện tập.{' '}
        <a href="/flashcards/manage">Về Flashcard của tôi</a>
      </p>
    );
  return <Exercise cards={cards} name={name} />;
}
export function Exercise({ cards, name, pool=cards, initialMode, onReturn }: {
 cards:Card[]; name:string; pool?:Card[]; initialMode?:number; onReturn?:()=>void
}) {
  const [sessions, setSessions] = useState(() => [
    round(cards, pool),
    round(cards, pool),
  ]);
  const [mode, setMode] = useState(() =>
    sessions[0].choices.length > 1 ? (initialMode ?? 0) : 1,
  );
  const current = sessions[mode];
  const { index, answer, checked, missed, choices } = current;
  const card = current.cards[index];
  const count = current.cards.length;
  const typing = mode === 1;
  const correct = current.savedCorrect;
  const [saving, setSaving] = useState(false);
  const locked = useRef(false);
  function update(changes: Partial<typeof current>) {
    setSessions((previous) =>
      previous.map((session, i) =>
        i === mode ? { ...session, ...changes } : session,
      ),
    );
  }
  async function submit() {
    if (locked.current) return;
    if (!checked) {
      if (!answer.trim() || (!typing && choices.length < 2)) return;
      locked.current = true;
      setSaving(true);
      try {
        const result = await request<{correct:boolean;front:string;back:string}>('flashcards/practice/answers','POST',{
          sessionId:current.sessionId,mode:typing?'typing':'choice',position:index+1,total:count,cardId:card.id,answer
        });
        const snapshot={...card,front:result.front,back:result.back};
        const updated=[...current.cards];
        updated[index]=snapshot;
        update({cards:updated,checked:true,error:'',savedCorrect:result.correct,missed:result.correct?missed:[...missed,snapshot]});
      } catch(e) {
        update({error:e instanceof Error?e.message:'Không lưu được câu trả lời.'});
      } finally {
        locked.current=false;
        setSaving(false);
      }
      return;
    }
    const next = current.cards[index + 1];
    update({
      index: index + 1,
      checked: false,
      answer: '',
      choices: next ? choicesFor(next, pool) : [],
    });
  }
  const hint = card?.example?.replace(
    new RegExp(card.front.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'),
    '________',
  );
  return (
    <div id="review25" className="practice28">
      <aside>
        <a href="/flashcards/manage">← Flashcard của tôi</a>
        <h2>{name}</h2>
        <ModePicker mode={mode} setMode={setMode} saving={saving}/>
        <div className="score">
          <span className="right">
            ✓ Đúng {index + Number(checked) - missed.length}
          </span>
          <span className="wrong">× Sai {missed.length}</span>
        </div>
        {onReturn ? <button disabled={saving} className="secondary" onClick={onReturn}>← Chọn lại từ</button> : <p><a href="/flashcards/weak">Luyện tập từ vựng yếu →</a></p>}
        <p><a href="/flashcards/history#practice">Lịch sử luyện tập →</a></p>
        <p><a href="/flashcards/stats#practice">Độ chính xác theo từ →</a></p>
      </aside>
      <section id="session25">
        {!card ? (
          <div className="end">
            <h2>Hoàn thành lượt luyện tập</h2>
            <strong>
              {count - missed.length} / {count}
            </strong>
            <span>
              {missed.length
                ? 'Bạn còn ' + missed.length + ' câu cần luyện lại.'
                : 'Bạn đã trả lời đúng tất cả các câu!'}
            </span>
            {!!missed.length && (
              <button
                className="primary"
                onClick={() => update(round(missed, pool))}
              >
                Luyện lại câu sai
              </button>
            )}
            <button
              className="secondary"
              onClick={() => update(round(cards, pool))}
            >
              {onReturn ? 'Làm lại nhóm đã chọn' : 'Làm lại cả bộ'}
            </button>
          </div>
        ) : !typing && choices.length < 2 ? (
          <div className="end">
            <p>Cần ít nhất hai từ có nghĩa khác nhau để tạo câu trắc nghiệm.</p>
            <button className="primary" onClick={() => setMode(1)}>
              Luyện nhập từ
            </button>
          </div>
        ) : (
          <>
            <div className="meta25">
              <span className="pill25">
                {typing ? 'Nhập từ tiếng Anh' : 'Chọn nghĩa đúng'}
              </span>
              <b>
                Câu {index + 1} / {count}
              </b>
            </div>
            <progress
              aria-label="Số câu đã làm"
              max={count}
              value={index + Number(checked)}
            />
            <div className="stage">
              <small>{card.part_of_speech}</small>
              <div className="meta25" style={{ justifyContent: 'center' }}>
                <strong>{typing ? card.back : card.front}</strong>
                <button
                  className="audio"
                  aria-label="Nghe phát âm"
                  onClick={() => speak(card.front)}
                >
                  <svg
                    width="21"
                    height="21"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                  >
                    <path d="M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14" />
                  </svg>
                </button>
              </div>
              <small>{typing ? hint : card.phonetic}</small>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              {typing ? (
                <input
                  aria-label="Từ tiếng Anh"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="Nhập từ tiếng Anh..."
                  value={answer}
                  maxLength={10000}
                  disabled={checked || saving || !!current.error}
                  onChange={(e) => update({ answer: e.target.value })}
                />
              ) : (
                <div className="options">
                  {choices.map((option, i) => (
                    <button
                      key={option}
                      type="button"
                      className={
                        'choice ' +
                        (checked
                          ? option === card.back
                            ? 'right'
                            : answer === option
                              ? 'wrong'
                              : ''
                          : '')
                      }
                      aria-pressed={answer === option}
                      disabled={checked || saving || !!current.error}
                      onClick={() => update({ answer: option })}
                    >
                      <b>{'ABCD'[i]}</b>
                      {option}
                    </button>
                  ))}
                </div>
              )}
              {checked && (
                <div
                  role="status"
                  className={'feedback ' + (correct ? 'right' : 'wrong')}
                >
                  <b>
                    {correct ? 'Chính xác!' : 'Đáp án đúng'}　{card.front} ·{' '}
                    {card.back}
                  </b>
                  <br />
                  {card.example}
                </div>
              )}
              <div className="meta25">
                <small>
                  {checked
                    ? ''
                    : typing
                      ? 'Nhấn Enter để kiểm tra'
                      : 'Chọn một đáp án'}
                </small>
                {current.error && <p role="alert">{current.error} <a href="/flashcards/history#practice">Xem lịch sử</a></p>}
                <button className="primary" disabled={saving || !answer.trim()}>
                  {checked
                    ? index === count - 1
                      ? 'Xem kết quả'
                      : 'Câu tiếp theo →'
                    : saving ? 'Đang lưu…' : current.error ? 'Thử lưu lại' : 'Kiểm tra'}
                </button>
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  );
}

export function ModePicker({mode,setMode,saving=false}:{mode:number;setMode:(mode:number)=>void;saving?:boolean}){
 return (        <div className="modes">
          {['Chọn nghĩa', 'Nhập từ'].map((label, i) => (
            <button
              disabled={saving}
              key={label}
              className="mode"
              aria-pressed={mode === i}
              onClick={() => setMode(i)}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                stroke="currentColor"
                fill="none"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path
                  d={
                    i
                      ? 'M4 16L17 3l4 4L8 20l-5 1zM14 6l4 4'
                      : 'M12 3a9 9 0 1 0 .01 0M7 12l3 3 7-7'
                  }
                />
              </svg>
              {label}
            </button>
          ))}
        </div>
);
}
