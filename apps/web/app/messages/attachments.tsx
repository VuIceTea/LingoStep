import { useEffect, useRef, useState } from 'react';
import { icon } from './icons';
import './attachments.css';

export type ChatFile = {
  name: string;
  type: string;
  size: number;
  duration: number | null;
};
const size = (n: number) =>
  n < 1048576 ? Math.ceil(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
const clock = (n: number) =>
  Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
const endpoint = '/api/auth/message-file';
function mic() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      aria-hidden
    >
      <rect x="9" y="2" width="6" height="13" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v4M9 22h6" />
    </svg>
  );
}
export function Attachment({
  group = false,
  file,
  id,
  loaded,
}: {
  group?: boolean;
  file: ChatFile;
  id: string;
  loaded: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const src = endpoint + '?id=' + id + (group ? '&group=1' : '');
  const [broken, fail] = useState(false);
  const image = file.type.startsWith('image/'),
    audio = file.type.startsWith('audio/');
  return (
    <div className="attachment51">
      {broken ? (
        <small>Không thể xem trước tệp.</small>
      ) : image ? (
        <button
          type="button"
          title="Phóng to ảnh"
          onClick={() => dialog.current?.showModal()}
        >
          <img
            alt={file.name}
            src={src}
            onLoad={loaded}
            onError={() => fail(true)}
          />
        </button>
      ) : audio ? (
        <audio controls preload="none" src={src} onError={() => fail(true)} />
      ) : null}
      <a className="download51" href={src} download={file.name}>
        {audio ? mic() : icon('clip')}
        <span>
          {audio
            ? 'Âm thanh · ' + clock(Math.floor((file.duration || 0) / 1000))
            : file.name}
          <small>{size(file.size)} · Tải xuống</small>
        </span>
      </a>
      {image && (
        <dialog className="zoom51" ref={dialog}>
          <div className="chatRow">
            <a href={src} download={file.name}>
              Tải ảnh
            </a>
            <button
              type="button"
              title="Đóng"
              className="round"
              onClick={() => dialog.current?.close()}
            >
              {icon('x')}
            </button>
          </div>
          <img src={src} loading="lazy" alt={file.name} />
        </dialog>
      )}
    </div>
  );
}

// Encode mono PCM so voice clips from different browsers use the same format.
async function voice(blob: Blob) {
  const ctx = new OfflineAudioContext(1, 1, 16000);
  const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  const samples = decoded.getChannelData(0).subarray(0, 16000 * 120);
  const b = new ArrayBuffer(44 + samples.length * 2),
    v = new DataView(b);
  const text = (at: number, s: string) =>
    new Uint8Array(b, at, s.length).set(new TextEncoder().encode(s));
  text(0, 'RIFF');
  v.setUint32(4, b.byteLength - 8, true);
  text(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 16000, true);
  v.setUint32(28, 32000, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  text(36, 'data');
  v.setUint32(40, b.byteLength - 44, true);
  samples.forEach((x, i) =>
    v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true),
  );
  return new File([b], 'Ghi-am.wav', { type: 'audio/wav' });
}
export function UploadTools({
  group = false,
  reply,
  peer,
  name,
  lesson,
  sent,
}: {
  group?: boolean;
  reply?: string;
  peer: string;
  name: string;
  lesson?: () => void;
  sent: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    picker = useRef<HTMLInputElement>(null),
    rec = useRef<MediaRecorder | null>(null),
    timer = useRef<number | undefined>(undefined),
    generation = useRef(0);
  const [file, set] = useState<File>(),
    [src, url] = useState(''),
    [error, warn] = useState(''),
    [stage, status] = useState(''),
    [seconds, tick] = useState(0);
  useEffect(() => () => release(), []);
  useEffect(() => {
    if (!file) {
      url('');
      return;
    }
    const u = URL.createObjectURL(file);
    url(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  function release() {
    generation.current++;
    clearInterval(timer.current);
    const r = rec.current;
    if (r) {
      r.onstop = null;
      if (r.state !== 'inactive') r.stop();
      r.stream.getTracks().forEach((t) => t.stop());
      rec.current = null;
    }
  }
  function clear() {
    release();
    set(undefined);
    warn('');
    status('');
    tick(0);
  }
  function finish() {
    const r = rec.current;
    if (!r || r.state === 'inactive') return;
    clearInterval(timer.current);
    status('processing');
    r.stop();
    r.stream.getTracks().forEach((t) => t.stop());
  }
  async function record() {
    clear();
    dialog.current?.showModal();
    const token = generation.current;
    status('asking');
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (token !== generation.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const r = new MediaRecorder(stream),
        parts: Blob[] = [];
      rec.current = r;
      r.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data);
      };
      r.onstop = async () => {
        clearInterval(timer.current);
        r.stream.getTracks().forEach((t) => t.stop());
        try {
          const f = await voice(new Blob(parts, { type: r.mimeType }));
          if (token === generation.current) set(f);
        } catch {
          if (token === generation.current)
            warn('Không đọc được ghi âm. Hãy ghi lại.');
        } finally {
          if (token === generation.current) status('');
        }
      };
      r.start();
      status('recording');
      const start = Date.now();
      timer.current = window.setInterval(() => {
        const n = Math.floor((Date.now() - start) / 1000);
        tick(n);
        if (n >= 120) finish();
      }, 250);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      if (token === generation.current) {
        status('');
        warn(
          'Không mở được micro. Hãy kiểm tra quyền micro và dùng HTTPS hoặc localhost.',
        );
      }
    }
  }
  async function upload() {
    if (!file || stage) return;
    status('sending');
    warn('');
    try {
      const form = new FormData();
      form.append('file', file, encodeURIComponent(file.name));
      const r = await fetch(
        endpoint +
          '?peer=' +
          peer +
          (group ? '&group=1' : '') +
          (reply ? '&reply=' + reply : ''),
        {
          method: 'POST',
          body: form,
        },
      );
      if (!r.ok)
        throw new Error(
          r.status === 413
            ? 'Tệp vượt quá 10 MB.'
            : r.status === 400
              ? 'Định dạng hoặc nội dung tệp không hợp lệ.'
              : r.status === 401
                ? 'Phiên đăng nhập đã hết hạn.'
                : 'Chưa gửi được tệp. Hãy thử lại.',
        );
      dialog.current?.close();
      sent();
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Gửi thất bại.');
      status('');
    }
  }
  return (
    <>
      <button
        type="button"
        title="Đính kèm"
        className="round"
        onClick={() => dialog.current?.showModal()}
      >
        {icon('clip', 20)}
      </button>
      <button type="button" title="Ghi âm" className="round" onClick={record}>
        {mic()}
      </button>
      <input
        hidden
        ref={picker}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,.pdf,.docx,.xlsx,.pptx,.txt,.wav,.mp3"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          clear();
          if (f.size > 10485760 || !f.size || f.name.length > 180) {
            warn(
              'Chọn tệp có dữ liệu, tối đa 10 MB và tên không quá 180 ký tự.',
            );
            return;
          }
          set(f);
        }}
      />
      <dialog
        ref={dialog}
        className="upload51"
        onClose={clear}
        onCancel={(e) => {
          if (stage === 'sending') e.preventDefault();
        }}
      >
        <div className="chatRow">
          <h2>{file ? 'Xem trước' : stage ? 'Tin nhắn thoại' : 'Đính kèm'}</h2>
          <button
            type="button"
            className="round"
            disabled={stage === 'sending'}
            title="Đóng"
            onClick={() => dialog.current?.close()}
          >
            {icon('x')}
          </button>
        </div>
        <p>
          Gửi cho <b>{name}</b>
        </p>
        {stage === 'recording' ? (
          <button className="wide stop51" type="button" onClick={finish}>
            ■ Dừng ghi âm · {clock(seconds)} / 2:00
          </button>
        ) : stage === 'asking' ? (
          <p>Đang xin quyền micro…</p>
        ) : stage === 'processing' ? (
          <p>Đang xử lý…</p>
        ) : file ? (
          <>
            <div className="preview51">
              {/^image\/(png|jpeg|webp)$/.test(file.type) ? (
                <img alt="Xem trước" src={src || undefined} />
              ) : file.type.startsWith('audio/') ? (
                <audio src={src || undefined} controls />
              ) : (
                icon('clip', 30)
              )}
              <p>
                {file.name} · {size(file.size)}
              </p>
            </div>
            <button
              className="wide solid"
              type="button"
              disabled={!!stage}
              onClick={upload}
            >
              {stage ? 'Đang gửi…' : 'Gửi tệp'}
            </button>
          </>
        ) : (
          <>
            <button
              className="wide"
              type="button"
              onClick={() => picker.current?.click()}
            >
              {icon('clip')} Chọn ảnh hoặc tệp
            </button>
            <button className="wide" type="button" onClick={record}>
              {mic()} Ghi âm tối đa 2 phút
            </button>
            {lesson && (
              <button
                className="wide"
                type="button"
                onClick={() => {
                  dialog.current?.close();
                  lesson();
                }}
              >
                {icon('book')} Chia sẻ bài học
              </button>
            )}
            <small>
              JPG, PNG, WebP, PDF, TXT, DOCX, XLSX, PPTX, MP3 hoặc WAV · tối đa
              10 MB
            </small>
          </>
        )}
        {error && (
          <p role="alert" className="danger">
            {error}
          </p>
        )}
      </dialog>
    </>
  );
}
