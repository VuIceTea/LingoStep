'use client';
import { useState } from 'react';
export type Question = {
  id: string;
  question: string;
  answer: string;
  topic: string;
};
export function Questions({
  topics,
  rows,
}: {
  topics: string[];
  rows: Question[];
}) {
  const [q, set] = useState('');
  const visible = rows.filter((x) =>
    [x.topic, x.question, x.answer]
      .join(' ')
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  );
  return (
    <div style={{ overflowWrap: 'anywhere' }}>
      <input
        aria-label="Tìm kiếm FAQ"
        placeholder="Tìm câu hỏi, câu trả lời…"
        type="search"
        value={q}
        onChange={(e) => set(e.target.value)}
        style={{
          width: '100%',
          background: '#f1f7f4',
          padding: 16,
          borderRadius: 16,
          border: 0,
          font: 'inherit',
          marginTop: 20,
        }}
      />
      {topics.map((t) => {
        const answers = visible.filter((x) => x.topic === t);
        return (
          answers.length > 0 && (
            <section key={t}>
              <h3 style={{ color: '#008468', marginTop: 24 }}>{t}</h3>
              {answers.map((x) => (
                <details
                  key={x.id}
                  style={{ borderBottom: '1px solid #e5efeb' }}
                >
                  <summary
                    style={{
                      fontWeight: 600,
                      cursor: 'pointer',
                      padding: '16px 0',
                    }}
                  >
                    {x.question}
                  </summary>
                  <p
                    style={{
                      whiteSpace: 'pre-wrap',
                      lineHeight: 1.75,
                      color: '#42645e',
                      marginBottom: 16,
                    }}
                  >
                    {x.answer}
                  </p>
                </details>
              ))}
            </section>
          )
        );
      })}
      {!visible.length && (
        <p style={{ marginTop: 24 }}>
          {rows.length
            ? 'Không tìm thấy câu hỏi phù hợp.'
            : 'Chưa có câu hỏi được xuất bản.'}
        </p>
      )}
    </div>
  );
}
