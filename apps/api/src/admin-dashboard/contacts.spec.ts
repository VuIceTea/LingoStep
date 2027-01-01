import { describe, expect, it } from 'vitest';
import { contactForm, updateContact } from './contacts.service.js';

describe('Website contacts', () => {
  const form = { name: 'Mai', email: 'mai@example.com', topic: 'Khác', title: 'Test', body: 'Hello' };
  it('accepts guest feedback without administrative fields', () => {
    expect(contactForm.parse(form)).toEqual(form);
    expect(contactForm.safeParse({ ...form, status: 'answered' }).success).toBe(false);
  });
  it('rejects multiline mail subjects', () => {
    expect(contactForm.safeParse({ ...form, title: 'Test\r\nBcc: other@example.com' }).success).toBe(false);
  });
  it('requires a revision and prevents changing the recipient', () => {
    const reply = { id: 1, action: 'reply', body: 'Thanks' };
    expect(updateContact.safeParse(reply).success).toBe(false);
    expect(updateContact.safeParse({ ...reply, revision: 0 }).success).toBe(true);
    expect(updateContact.safeParse({ ...reply, revision: 0, to: form.email }).success).toBe(false);
  });
});
