import { FileMailTransport, MailTransport, SmtpTransport, type MailModuleOptions } from '@nestjs/mail';
import { resolve } from 'node:path';

class DisabledMailTransport extends MailTransport {
  async send(): Promise<never> { throw new Error('Email delivery is disabled'); }
}

export function emailVerificationConfig(env: NodeJS.ProcessEnv = process.env) {
  const production = env.NODE_ENV === 'production';
  const mode = env.MAIL_TRANSPORT || (production ? 'disabled' : 'file');
  if (!['file', 'smtp', 'disabled'].includes(mode) || (production && mode === 'file'))
    throw new Error('Invalid MAIL_TRANSPORT');
  let verifyUrl: URL | null = null;
  if (mode !== 'disabled') {
    try { verifyUrl = new URL(env.WEB_EMAIL_VERIFY_URL || (production ? '' : 'http://localhost:3001/settings/verify-email')); }
    catch { throw new Error('WEB_EMAIL_VERIFY_URL is required'); }
    if (!['http:', 'https:'].includes(verifyUrl.protocol) || verifyUrl.username || verifyUrl.password ||
        verifyUrl.search || verifyUrl.hash || (production && verifyUrl.protocol !== 'https:'))
      throw new Error('Invalid WEB_EMAIL_VERIFY_URL');
  }
  if (mode === 'smtp') {
    let smtp: URL;
    try { smtp = new URL(env.SMTP_URL || ''); } catch { throw new Error('SMTP_URL is required'); }
    if (!['smtp:', 'smtps:'].includes(smtp.protocol) || !env.MAIL_FROM) throw new Error('Invalid SMTP configuration');
  }
  return { mode, verifyUrl };
}

export function verificationMailOptions(env: NodeJS.ProcessEnv = process.env): MailModuleOptions {
  const { mode } = emailVerificationConfig(env);
  const transport = mode === 'file' ? new FileMailTransport({ directory: resolve(env.MAIL_DIRECTORY || '.local-mail'), log: false })
    : mode === 'smtp' ? new SmtpTransport({ url: env.SMTP_URL!, pool: true })
    : new DisabledMailTransport();
  return { transport, from: env.MAIL_FROM || 'LingoStep <no-reply@localhost>', retry: false };
}
