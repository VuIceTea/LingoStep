import { describe, expect, it } from 'vitest';
import { emailVerificationConfig } from './email-verification.config.js';

describe('email verification configuration', () => {
  it('defaults to local file delivery in development and disabled in production', () => {
    expect(emailVerificationConfig({ NODE_ENV: 'development' }).mode).toBe('file');
    expect(emailVerificationConfig({ NODE_ENV: 'production' }).mode).toBe('disabled');
  });
  it('rejects file delivery and insecure verification URLs in production', () => {
    expect(() => emailVerificationConfig({ NODE_ENV: 'production', MAIL_TRANSPORT: 'file' })).toThrow();
    expect(() => emailVerificationConfig({ NODE_ENV: 'production', MAIL_TRANSPORT: 'smtp',
      WEB_EMAIL_VERIFY_URL: 'http://example.com/verify', SMTP_URL: 'smtp://localhost', MAIL_FROM: 'test@example.com' })).toThrow();
  });
  it('requires SMTP settings and accepts a configured HTTPS URL', () => {
    expect(() => emailVerificationConfig({ MAIL_TRANSPORT: 'smtp' })).toThrow();
    expect(emailVerificationConfig({ NODE_ENV: 'production', MAIL_TRANSPORT: 'smtp',
      WEB_EMAIL_VERIFY_URL: 'https://example.com/verify', SMTP_URL: 'smtps://localhost', MAIL_FROM: 'test@example.com' }).mode).toBe('smtp');
  });
});
