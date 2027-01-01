import { expect, it } from 'vitest';
import { renderMail } from './system-mail.js';
const template = {
  subject: 'Chào {tên}',
  body: '{khóa học} · {học phí}',
  label: 'Mở',
};
it.each(['verify', 'reset'])('excludes the %s token from history', (event) => {
  const link = 'https://example.com/#token=secret';
  const { subject, body, text } = renderMail(template, {
    event,
    recipient: 'test@example.com',
    link,
  });
  expect(text).toContain(link);
  expect(subject + body).not.toContain('secret');
});
it('renders variables without recursive substitution or multiline subjects', () => {
  const result = renderMail(template, {
    event: 'payment',
    recipient: 'test@example.com',
    name: 'A\r\nB',
    course: 'TOEIC {tên}',
    amount: 150000,
  });
  expect(result.subject).toBe('Chào A B');
  expect(result.text).toContain('TOEIC {tên} · 150.000 ₫');
});
it('preserves contact content even if a template omits the placeholder', () => {
  expect(
    renderMail(template, {
      event: 'contact',
      recipient: 'test@example.com',
      content: 'Xin chào',
    }).text,
  ).toContain('Xin chào');
});
