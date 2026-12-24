import { useState, useEffect, useRef } from 'react';
import type { OpenPanel } from './catalog';
import { catalog, words } from './catalog';
import { policies } from './policies';
export function Panel({ name, open }: { name: string; open: OpenPanel }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0),
    [back, flip] = useState(false),
    [message, setMessage] = useState('');
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const policy = policies[name as keyof typeof policies],
    item = catalog[Number(name)],
    register = name === 'register';
  const close = () => ref.current?.close();
  let title, body;
  if (policy) {
    title = policy.title;
    body = (
      <>
        <small className="draft">
          Bản dự thảo · Chưa áp dụng cho giao dịch thật
        </small>
        {policy.parts.map((part) => {
          const [head, content] = part.split('|');
          return (
            <div key={part}>
              {content && <h3>{head}</h3>}
              <p>{content || head}</p>
            </div>
          );
        })}
        <button className="cta" onClick={close}>
          Đóng
        </button>
      </>
    );
  } else if (item) {
    title = item.title;
    body = (
      <>
        <p>{item.summary}</p>
        <p>{item.description}</p>
        <small>Minh họa · Chưa mở bán hoặc thu phí</small>
        <button className="cta" onClick={() => open('login')}>
          {item.cover ? 'Đăng nhập để ghi danh' : 'Đăng nhập để làm bài'}
        </button>
      </>
    );
  } else if (name === 'flash') {
    title = 'Thẻ từ vựng · ' + (index + 1) + '/' + words.length;
    body = (
      <>
        <p>Bấm lên thẻ để lật.</p>
        <button className="flash" onClick={() => flip(!back)}>
          {words[index][Number(back)]}
          <small>{back ? 'Nghĩa tiếng Việt' : 'Tiếng Anh'}</small>
        </button>
        <button
          className="cta"
          onClick={() => {
            flip(false);
            setIndex((index + 1) % words.length);
          }}
        >
          Thẻ tiếp theo →
        </button>
      </>
    );
  } else if (name === 'verify') {
    title = 'Tra cứu giấy xác nhận';
    body = (
      <>
        <p>Xem thử với mã mẫu LS-DEMO.</p>
        <input aria-label="Mã tra cứu" defaultValue="LS-DEMO" />
        <button
          className="cta"
          onClick={() =>
            setMessage(
              ref.current?.querySelector('input')?.value.trim() === 'LS-DEMO'
                ? 'Ví dụ · Mai Phạm đã hoàn thành IELTS Foundation. Dữ liệu mô phỏng, chưa xác minh blockchain.'
                : 'Bản xem thử chỉ hỗ trợ mã LS-DEMO.',
            )
          }
        >
          Tra cứu
        </button>
        <p role="status">{message}</p>
      </>
    );
  } else if (name === 'done') {
    title = 'Hoàn tất xem thử';
    body = (
      <>
        <p>
          Khi kết nối backend, bạn sẽ được chuyển đến khu vực học tập sau khi
          đăng nhập.
        </p>
        <button className="cta" onClick={close}>
          Về trang chủ
        </button>
      </>
    );
  } else {
    title = register ? 'Đăng ký' : 'Đăng nhập';
    body = (
      <>
        <p>Đây là màn hình minh họa. Hãy dùng thông tin mẫu.</p>
        {register && (
          <input aria-label="Tên hiển thị" value="Mai Phạm" readOnly />
        )}
        <input aria-label="Email" value="mai@example.com" readOnly />
        <input aria-label="Mật khẩu" value="••••••••" readOnly />
        <button className="cta" onClick={() => open('done')}>
          {title}
        </button>
        <button onClick={() => open(register ? 'login' : 'register')}>
          {register
            ? 'Đã có tài khoản? Đăng nhập'
            : 'Chưa có tài khoản? Đăng ký'}
        </button>
      </>
    );
  }
  return (
    <dialog
      ref={ref}
      onClose={() => open('')}
      aria-labelledby="panel-title"
      className={policy ? 'policy' : ''}
    >
      <button className="close" aria-label="Đóng" onClick={close}>
        ×
      </button>
      <div id="panel">
        <h2 id="panel-title">{title}</h2>
        {body}
      </div>
      <small>Bản mẫu giao diện · Không gửi dữ liệu</small>
    </dialog>
  );
}
