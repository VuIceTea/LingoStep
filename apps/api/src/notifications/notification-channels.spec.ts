import { describe, expect, it } from 'vitest';
import { channelsFor, muted, pushAllowed } from './notification-channels.js';
import { updateNotificationSettingsSchema as schema } from './dto/notification-settings.dto.js';

describe('notification channels', () => {
  it('groups result and credential events independently for each destination', () => {
    const c = channelsFor(null);
    c.tests.browser = false;
    c.credentials.inApp = false;
    const muted_web = muted(c, 'browser'),
      muted_in_app = muted(c, 'inApp');
    expect(muted_web).toEqual(['test_submitted', 'test_result']);
    expect(muted_in_app).toEqual([
      'credential_issued',
      'credential_anchored',
      'credential_revoked',
    ]);
    expect(
      channelsFor({ flashcard_reminders: true, muted_web, muted_in_app }),
    ).toEqual(c);
  });
  it('honors the saved and current Web Push settings when delivering or retrying', () => {
    const n = { type: 'test_result', web_push: true };
    const pref = { muted_web: ['test_result'], flashcard_reminders: false };
    expect(pushAllowed(n, 'web_push', pref)).toBe(false);
    expect(pushAllowed(n, 'expo', pref)).toBe(true);
    expect(pushAllowed({ ...n, web_push: false }, 'web_push', null)).toBe(
      false,
    );
    expect(pushAllowed(n, 'web_push', null)).toBe(true);
  });
  it('keeps legacy Flashcard opt-outs', () => {
    expect(
      channelsFor({
        flashcard_reminders: false,
        muted_in_app: [],
        muted_web: [],
      }).flashcards,
    ).toEqual({ inApp: false, browser: false });
  });
  it('accepts complete preferences and a local reminder schedule', () => {
    expect(
      schema.safeParse({
        channels: channelsFor(null),
        timeZone: 'Asia/Ho_Chi_Minh',
        reminderTime: '19:30',
      }).success,
    ).toBe(true);
  });
  it.each([
    { channels: {} },
    { timeZone: 'Unknown/Bad' },
    { reminderTime: '24:00' },
    {
      channels: {
        ...channelsFor(null),
        tests: { inApp: true, browser: 'true' },
      },
    },
  ])('rejects invalid settings %o', (body) => {
    expect(schema.safeParse(body).success).toBe(false);
  });
});
