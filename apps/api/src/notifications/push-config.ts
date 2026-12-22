export function pushEnabled() { return process.env.PUSH_DELIVERY_ENABLED === 'true'; }
export function vapidConfig() {
  const subject = process.env.VAPID_SUBJECT, publicKey = process.env.VAPID_PUBLIC_KEY, privateKey = process.env.VAPID_PRIVATE_KEY;
  return subject && publicKey && privateKey ? { subject, publicKey, privateKey } : undefined;
}
// Only known browser push services may receive outbound requests.
export function allowedPushEndpoint(value: string) {
  try {
    const u = new URL(value);
    const h = u.hostname.toLowerCase();
    return u.protocol === 'https:' && !u.username && !u.password && !u.hash && (!u.port || u.port === '443') &&
      (h === 'fcm.googleapis.com' || h === 'web.push.apple.com' ||
       h.endsWith('.push.services.mozilla.com') || h.endsWith('.notify.windows.com'));
  } catch { return false; }
}
