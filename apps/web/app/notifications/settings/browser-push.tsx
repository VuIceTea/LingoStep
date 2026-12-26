import { useEffect, useState } from 'react';
import { request } from '../../student/client';
import { Mark } from '../../courses/catalog';
type Device = {
  id: string;
  installation_id: string;
  disabled_at: string | null;
  platform: string;
};
type Config = { enabled: boolean; vapidPublicKey: string | null };
const key = 'lingostep.webPush.installation';
const supported = () =>
  window.isSecureContext &&
  'serviceWorker' in navigator &&
  'Notification' in window &&
  'PushManager' in window;
async function subscription() {
  const reg = await navigator.serviceWorker.getRegistration('/notifications/');
  return reg?.pushManager.getSubscription();
}
export default function BrowserPush() {
  const [config, setConfig] = useState<Config>(),
    [device, setDevice] = useState<Device>(),
    [busy, setBusy] = useState(true),
    [error, warn] = useState(''),
    [active, setActive] = useState(false),
    [blocked, setBlocked] = useState(false);
  useEffect(() => {
    let live = true;
    async function check() {
      if (!supported())
        throw Error(
          'Trình duyệt này chưa hỗ trợ Web Push. Hãy dùng HTTPS hoặc localhost.',
        );
      const [cfg, devices, sub] = await Promise.all([
        request<Config>('notifications/push-config'),
        request<Device[]>('notifications/devices'),
        subscription(),
      ]);
      if (!live) return;
      const current = devices.find(
        (d) =>
          d.platform === 'web' &&
          d.installation_id === localStorage.getItem(key),
      );
      setConfig(cfg);
      setDevice(current);
      setBlocked(Notification.permission === 'denied');
      setActive(
        !!current &&
          !current.disabled_at &&
          !!sub &&
          Notification.permission === 'granted',
      );
    }
    check()
      .catch((e) => {
        if (live) warn(e.message);
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, []);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    warn('');
    try {
      await action();
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Không thể cập nhật thiết bị.');
    } finally {
      setBusy(false);
    }
  }
  async function enable() {
    if (!config?.vapidPublicKey) return;
    const permission = await Notification.requestPermission();
    setBlocked(permission === 'denied');
    if (permission !== 'granted') throw Error('Chưa được cấp quyền thông báo.');
    const installationId = localStorage.getItem(key) || crypto.randomUUID();
    localStorage.setItem(key, installationId);
    await navigator.serviceWorker.register('/lingostep-push.js', {
      scope: '/notifications/',
    });
    const reg = await navigator.serviceWorker.ready;
    const bytes = Uint8Array.from(
      atob(config.vapidPublicKey.replaceAll('-', '+').replaceAll('_', '/')),
      (c) => c.charCodeAt(0),
    );
    const old = await reg.pushManager.getSubscription();
    const sub =
      old ||
      (await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: bytes,
      }));
    try {
      const result = await request<Device>('notifications/devices', 'POST', {
        platform: 'web',
        installationId,
        subscription: { endpoint: sub.endpoint, keys: sub.toJSON().keys },
      });
      setDevice(result);
      setActive(true);
    } catch (e) {
      if (!old) await sub.unsubscribe();
      throw Error(
        'Không thể đăng ký thiết bị. Kiểm tra kết nối và tài khoản đã đăng ký trình duyệt này.',
      );
    }
  }
  async function disable() {
    if (!device) return;
    await request('notifications/devices/' + device.id, 'DELETE');
    setDevice(undefined);
    setActive(false);
    await (await subscription())?.unsubscribe();
  }
  async function test() {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification('LingoStep', {
      body: 'Bạn đã nhận được thông báo thử.',
      icon: '/icon.svg',
    });
  }
  const ready = config?.enabled && config.vapidPublicKey;
  return (
    <article>
      <div className="perm">
        <span
          className="glyph"
          style={{ background: '#dbf8ee', color: '#008364' }}
        >
          <Mark d="M3 4H21V17H3zM12 17v4M7 21h10M4 8h16M7 6h.1" />
        </span>
        <span className={'badge' + (active && ready ? '' : ' off')}>
          {busy
            ? 'Đang kiểm tra…'
            : active && ready
              ? '✓ Đã bật'
              : blocked
                ? 'Đã chặn'
                : 'Đã tắt'}
        </span>
      </div>
      <h2>Thông báo trình duyệt</h2>
      <p>
        {blocked
          ? 'Cho phép thông báo trong cài đặt trang web rồi tải lại trang.'
          : config && !ready
            ? 'Máy chủ chưa bật Web Push.'
            : active
              ? 'Nhận tin trên thiết bị này ngay cả khi bạn đang mở một tab khác.'
              : 'Bật thông báo để nhận tin trên thiết bị này.'}
      </p>
      {error && <p role="alert">{error}</p>}
      {ready && !blocked && (
        <button
          type="button"
          className="test"
          disabled={busy}
          onClick={() => run(active ? test : enable)}
        >
          <Mark d="M21 3L3 10l7 4 4 7zM10 14L21 3" />
          {active ? 'Gửi thông báo thử' : 'Bật thông báo'}
        </button>
      )}
      {device && (
        <button
          type="button"
          className="change"
          disabled={busy}
          onClick={() => run(disable)}
        >
          Tắt trên thiết bị này
        </button>
      )}
    </article>
  );
}
