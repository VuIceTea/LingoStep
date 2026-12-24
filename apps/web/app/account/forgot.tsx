import { useEffect, useRef, useState, type FormEvent } from 'react';
export function Forgot({ close }: { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [sent, setSent] = useState(false),
    [error, setError] = useState(false),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  async function request(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/auth/forgot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: new FormData(e.currentTarget).get('email'),
        }),
      });
      setSent(res.ok);
      setError(!res.ok);
    } catch {
      setError(true);
    }
    setBusy(false);
  }
  return (
    <dialog ref={dialog} onClose={close} aria-labelledby="forgot-title">
      <button className="close" onClick={close} aria-label="Đóng">
        ×
      </button>
      <h2 id="forgot-title">{sent ? 'Kiểm tra email' : 'Quên mật khẩu?'}</h2>
      {sent ? (
        <p>
          Nếu email có tài khoản dùng mật khẩu, bạn sẽ nhận được liên kết đặt
          lại có hiệu lực trong 15 phút.
        </p>
      ) : (
        <form onSubmit={request}>
          <p>Nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu.</p>
          <input
            type="email"
            aria-label="Email khôi phục"
            name="email"
            autoComplete="email"
            placeholder="ban@example.com"
            required
          />
          {error && <p role="alert">Chưa thể gửi yêu cầu. Hãy thử lại sau.</p>}
          <button className="cta" disabled={busy}>
            Gửi liên kết
          </button>
        </form>
      )}
    </dialog>
  );
}
