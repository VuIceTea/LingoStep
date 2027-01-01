import { AsyncLocalStorage } from 'node:async_hooks';
import { isIP } from 'node:net';
import type { Request } from 'express';
export function loginInfo(req: Request, login_method: string) {
  const ua = req.get('user-agent') ?? '';
  const browser = /Edg/.test(ua)
    ? 'Edge'
    : /Firefox|FxiOS/.test(ua)
      ? 'Firefox'
      : /Chrome|CriOS/.test(ua)
        ? 'Chrome'
        : /Safari/.test(ua)
          ? 'Safari'
          : 'Không xác định';
  const os = /iPad/.test(ua)
    ? 'iPadOS'
    : /iPhone/.test(ua)
      ? 'iOS'
      : /Android/.test(ua)
        ? 'Android'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Macintosh/.test(ua)
            ? 'macOS'
            : /Linux/.test(ua)
              ? 'Linux'
              : '';
  const device_type = /iPad|Tablet|Android(?!.*Mobile)/i.test(ua)
    ? 'tablet'
    : /Mobile|iPhone|Android/i.test(ua)
      ? 'phone'
      : os
        ? 'pc'
        : 'unknown';
  const remote=req.socket.remoteAddress??'';
  const peer=remote.startsWith('::ffff:')&&isIP(remote.slice(7))===4?remote.slice(7):remote;
  const forwarded = req.get('x-lingostep-ip')?.trim();
  const login_ip =
    process.env.TRUST_WEB_CLIENT_IP === 'true' &&
    ['127.0.0.1', '::1'].includes(peer) &&
    forwarded &&
    isIP(forwarded)
      ? forwarded
      : peer || null;
  return {
    device: [browser, os].filter(Boolean).join(' · '),
    device_type,
    login_ip,
    login_method,
  };
}
export const loginContext = new AsyncLocalStorage<
  ReturnType<typeof loginInfo>
>();
