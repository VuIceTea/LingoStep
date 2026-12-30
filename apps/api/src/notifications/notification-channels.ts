import type { Channels } from './dto/notification-settings.dto.js';
const groups: Record<keyof Channels, string[]> = {
  flashcards: ['flashcards_due'],
  enrollment: ['course_enrolled'],
  lessons: ['course_update'],
  tests: ['test_submitted', 'test_result'],
  credentials: [
    'credential_issued',
    'credential_anchored',
    'credential_revoked',
  ],
};
const keys = Object.keys(groups) as (keyof Channels)[];
export function muted(channels: Channels, channel: 'inApp' | 'browser') {
  return keys.flatMap((k) => (channels[k][channel] ? [] : groups[k]));
}
type Pref = {
  flashcard_reminders: boolean;
  muted_web: string[];
  muted_in_app: string[];
};
export function channelsFor(p: Pref | null) {
  const setting = (k: keyof Channels) => {
    const enabled = k !== 'flashcards' || p?.flashcard_reminders !== false;
    return {
      inApp: enabled && !p?.muted_in_app.includes(groups[k][0]),
      browser: enabled && !p?.muted_web.includes(groups[k][0]),
    };
  };
  return {
    flashcards: setting('flashcards'),
    enrollment: setting('enrollment'),
    lessons: setting('lessons'),
    tests: setting('tests'),
    credentials: setting('credentials'),
  };
}
export function pushAllowed(
  n: { type: string; web_push: boolean; data?: unknown },
  provider: string,
  p:
    | (Pick<Pref, 'flashcard_reminders' | 'muted_web'> & {
        streak_warning?: boolean;
      })
    | null,
) {
  if (n.type === 'admin_campaign') {
    if (provider !== 'web_push') return false;
    const pref = (n.data as { preference?: string } | null)?.preference;
    if (pref && p?.muted_web.includes(pref)) return false;
    if (pref === 'flashcards_due' && p?.flashcard_reminders === false)
      return false;
  }
  const type = n.type === 'flashcards_streak' ? 'flashcards_due' : n.type;
  if (n.type === 'flashcards_streak' && p?.streak_warning === false)
    return false;
  if (type === 'flashcards_due' && p?.flashcard_reminders === false)
    return false;
  return (
    provider !== 'web_push' || (n.web_push && !p?.muted_web?.includes(type))
  );
}
