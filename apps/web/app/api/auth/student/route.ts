import type { NextRequest } from 'next/server';
import { api, origin, json, authenticated } from '../session';
const routes: Record<string, string[]> = {
  GET: ['me/groups/:id/resources','me/groups','me/groups/:id',
    'me/chat-settings',
    'me/messages','me/messages/unread','me/messages/:id',
    'me/follows/matching',
    'dictionary/mine',
    'flashcard-decks/library',
    'test-attempts/history',
    'test-attempts/:id/retry/:id',
    'test-attempts/:id/retry/:id/result',
    'test-attempts/:id/time',
    'test-attempts/:id/review',
    'tests/:id/personal',
    'test-attempts/:id/resume',
    'tests/library/mine',
    'courses/:id/room',
    'courses/:id/progress',
    'courses/:id/resume',
    'test-attempts/:id/content',
    'test-attempts/:id/result',
    'test-attempts/:id/media/:id/url',
    'me/settings',
    'me/dashboard/home',
    'me/dashboard/profile',
    'me/dashboard/privacy',
    'me/dashboard/public/me',
    'me/dashboard/public/:id',
    'me/dashboard/courses',
    'credentials/mine',
    'notifications',
    'notifications/settings',
    'notifications/devices',
    'notifications/push-config',
    'courses?limit=50',
    'tests?limit=50',
    'flashcards/due',
    'flashcards/leaderboard/history',
    ...['week', 'month', 'all'].map((period) => 'flashcards/leaderboard?period=' + period),
    'flashcards/achievements',
    'flashcards/goal',
    'flashcards/practice/accuracy',
    'flashcards/history',
    'flashcards/:id/reviews',
    ...[7, 14, 30].map((days) => 'flashcards/stats?days=' + days),
    'tests/:id',
    'payments/vnpay/orders',
    'payments/vnpay/orders/:id',
    'enrollments/:id/access',
    'courses/:id/lessons',
    'courses/:id/lessons/:id',
    'courses/:id/lessons/:id/media-url',
  ],
  POST: ['me/groups','me/groups/:id',
    'me/chat-settings/:id/report',
    'me/messages/:id',
    'me/feed/comments',
    'notifications/live-ticket',
    'notifications/devices',
    'dictionary/mine',
    'flashcard-decks',
    'flashcard-decks/:id/cards',
    'flashcard-decks/starter/:id',
    ...[
      'business',
      'academic',
      'daily',
      'travel',
      'nature',
      'office',
      'education',
    ].map((slug) => 'flashcard-decks/starter/' + slug),
    'test-attempts/:id/retry',
    'test-attempts/:id/retry/:id/submit',
    'test-attempts',
    'test-attempts/:id/submit',
    'test-attempts/:id/expire',
    'me/settings/profile',
    'me/settings/password',
    'me/settings/revoke',
    'me/settings/unlink',
    'me/dashboard/minute',
    'payments/vnpay/checkout','payments/vnpay/quote',
    'enrollments',
    'flashcards',
    'flashcards/:id/review',
    'flashcards/practice/answers',
    'me/email-verification',
    'auth/verify-email',
  ],
  PUT: ['me/groups/:id',
    'me/chat-settings','me/chat-settings/:id',
    'me/messages/:id/action','me/messages/:id/read','me/messages/:id/typing',
    'me/follows/matching',
    'me/feed/cheer',
    'me/follows/:id',
    'flashcards/goal',
    'test-attempts/:id/retry/:id/answers/:id',
    'tests/:id/bookmark',
    'courses/:id/lessons/:id/note',
    'test-attempts/:id/answers/:id',
    'me/dashboard/goal',
    'me/dashboard/title',
    'me/dashboard/privacy',
    'courses/:id/lessons/:id/view',
    'courses/:id/lessons/:id/complete',
  ],
  DELETE: ['me/follows/:id','notifications/devices/:id','flashcard-decks/:id','flashcards/:id'],
  PATCH: [
    'flashcard-decks/cards/:id/deck',
    'notifications/settings',
    'flashcard-decks/:id',
    'flashcards/:id',
    'test-attempts/:id/answers',
    'notifications/read-all',
    'notifications/:id/read',
  ],
};
export async function POST(req: NextRequest) {
  if (
    req.headers.get('origin') !== origin ||
    !req.headers.get('content-type')?.startsWith('application/json')
  )
    return json({}, 403);
  const {
    path,
    method = 'GET',
    body,
  } = (await req.json().catch(() => null)) ?? {};
  if (
    typeof path !== 'string' ||
    typeof method !== 'string' ||
    !Object.hasOwn(routes, method) ||
    path.includes(':')
  )
    return json({}, 400);
  const key = path.replace(
    /\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}(?=\/|\?|$)/gi,
    '/:id',
  );
  if (
    !routes[method].includes(key) &&
    !(method === 'GET' && /^me\/groups\/:id\/decks\/[1-9]\d{0,18}$/.test(key)) &&
    !(method === 'GET' && /^me\/groups\/:id\?kind=(study|search|pins|images|files|audio)&q=(?:[a-zA-Z0-9_.!~*'()-]|%[a-fA-F0-9]{2}){0,400}(?:&before=[1-9]\d{0,18})?$/.test(key)) &&
    !(method === 'GET' && /^me\/messages\/:id\/library\?kind=(search|pins|images|files|audio)&page=[1-9]\d{0,4}&q=(?:[a-zA-Z0-9_.!~*'()-]|%[a-fA-F0-9]{2}){0,400}$/.test(key)) &&
    !(method === 'GET' && /^me\/(?:messages|groups)\/:id\?before=[1-9]\d{0,18}$/.test(key)) &&
    !(method === 'GET' && /^me\/follows\/discover\?q=(?:[a-zA-Z0-9_.!~*'()-]|%[a-fA-F0-9]{2}){0,400}&level=[0-4]&tier=[0-6]&follow=[0-2]&sort=[0-4]&page=[1-9][0-9]{0,4}$/.test(path)) &&
    !(method === 'GET' && /^me\/feed\/comments\?owner=[a-f0-9-]{36}&key=(badge|level|course|cards|tests|xp):[a-z0-9-]{1,80}&page=[1-9][0-9]{0,4}$/.test(path)) &&
    !(method === 'GET' && /^me\/feed\?kind=(all|badge|level|course|milestone)&page=[1-9][0-9]{0,4}(&owner=[a-f0-9-]{36})?$/.test(path)) &&
    !(method === 'GET' && /^me\/follows\?tab=(followers|following)&page=[1-9][0-9]{0,4}$/.test(path)) &&
    !(method === 'GET' && /^flashcards\/practice\/history\?page=[1-9][0-9]{0,4}$/.test(path)) &&
    !(
      method === 'GET' &&
      /^(?:enrollments\?limit=20|notifications\?limit=100)&page=[1-9][0-9]{0,4}$/.test(path)
    ) &&
    !(
      method === 'GET' &&
      /^credentials\/verify\/[a-zA-Z0-9_-]{1,150}$/.test(path)
    )
  )
    return json({}, 400);
  try {
    if (path === 'auth/verify-email') {
      const r = await api('/' + path, body ?? {}, undefined, method);
      return json({ ok: r.ok }, r.ok ? 200 : r.status);
    }
    return await authenticated(
      req,
      (token) =>
        api('/' + path, method === 'GET' ? undefined : body, token, method),
      true,
    );
  } catch {
    return json({}, 503);
  }
}
