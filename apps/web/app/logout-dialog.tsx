'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PiSignOutLight, PiXLight } from 'react-icons/pi';
import './logout-dialog.css';

export function LogoutDialog({
  close,
  redirect = '/',
  title = 'Đăng xuất khỏi LingoStep?',
  hint = 'Bạn sẽ cần đăng nhập lại để tiếp tục học trên thiết bị này.',
  confirm,
}: {
  close: () => void;
  redirect?: string;
  title?: string;
  hint?: string;
  confirm?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  async function submit() {
    if (busy) return;
    if (confirm) {
      confirm();
      return;
    }
    setBusy(true);
    setError(false);
    try {
      const response = await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (response.ok) {
        location.replace(redirect);
        return;
      }
    } catch {}
    setBusy(false);
    setError(true);
  }
  return createPortal(
    <dialog
      className="settings-logout"
      ref={dialog}
      aria-labelledby="logout-title"
      aria-describedby="logout-hint"
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
      onClose={close}
    >
      <button
        className="logout-close"
        disabled={busy}
        aria-label="Đóng"
        onClick={() => dialog.current?.close()}
      >
        <PiXLight />
      </button>
      <span className="logout-icon" aria-hidden="true">
        <PiSignOutLight />
      </span>
      <h2 id="logout-title">{title}</h2>
      <p id="logout-hint">{hint}</p>
      {error && <p role="alert">Chưa thể đăng xuất. Vui lòng thử lại.</p>}
      <div className="logout-actions">
        <button disabled={busy} onClick={() => dialog.current?.close()}>
          Hủy
        </button>
        <button disabled={busy} className="logout-submit" onClick={submit}>
          {busy ? 'Đang thoát…' : 'Đăng xuất'}
        </button>
      </div>
    </dialog>,
    document.body,
  );
}
