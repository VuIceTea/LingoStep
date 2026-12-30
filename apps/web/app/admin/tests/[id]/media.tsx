import { useState, useEffect, useRef } from 'react';
import { call, uploadType } from '../../media/client';
import { Icon } from '../../icons';
function usePreview(id: string | null) {
  const [src, set] = useState('');
  useEffect(() => {
    if (!id) return;
    const c = new AbortController();
    call<{ url: string }>('preview', id, undefined, c.signal)
      .then((r) => {
        if (!c.signal.aborted) set(r.url);
      })
      .catch(() => {
        if (!c.signal.aborted) set('error');
      });
    return () => c.abort();
  }, [id]);
  return src;
}
export function Media({
  image,
  audio,
  update,
  busy,
  report,
}: {
  image: string | null;
  audio: string | null;
  update?: (kind: 'image' | 'audio', id: string | null) => void;
  busy: (v: boolean) => void;
  report: (s: string) => void;
}) {
  const img = usePreview(image),
    sound = usePreview(audio),
    ref = useRef<HTMLDialogElement>(null);
  const [playing, play] = useState(false),
    player = useRef<HTMLAudioElement>(null);
  function upload(kind: 'image' | 'audio') {
    ref.current?.close();
    const f = document.createElement('input');
    f.type = 'file';
    f.accept = kind === 'image' ? '.jpg,.jpeg,.png,.webp' : '.mp3,.wav';
    f.onchange = async () => {
      const file = f.files?.[0];
      if (!file) return;
      busy(true);
      try {
        const action = uploadType(file);
        if (action !== (kind === 'image' ? 'images' : 'audio'))
          throw Error('Sai loại tệp.');
        const form = new FormData();
        form.set('file', file, encodeURIComponent(file.name));
        const asset = await call<{ id: string }>(action, '', form);
        update?.(kind, asset.id);
        report('Đã tải lên. Lưu bản nháp để liên kết tệp.');
      } catch (e) {
        report((e as Error).message);
      } finally {
        busy(false);
      }
    };
    f.click();
  }
  return (
    <div className="media48">
      <div className="photo48">
        {img && img !== 'error' ? (
          <img src={img} alt="Ảnh câu hỏi" />
        ) : (
          <span>{image ? 'Không có bản xem trước' : 'Ảnh câu hỏi'}</span>
        )}
        {update && (
          <button className="b48" onClick={() => upload('image')}>
            <Icon n="media" />
            {image ? 'Thay ảnh' : 'Thêm ảnh'}
          </button>
        )}
      </div>
      <div className="sound48">
        <div className="flex48">
          <Icon n="headset" />
          <b>Audio nhóm câu hỏi</b>
        </div>
        {sound && sound !== 'error' ? (
          <div className="flex48">
            <audio
              ref={player}
              onEnded={() => play(false)}
              onPause={() => play(false)}
              onPlay={() => play(true)}
              src={sound}
            />
            <button
              className="b48"
              onClick={() =>
                playing
                  ? player.current?.pause()
                  : player.current
                      ?.play()
                      .catch(() => report('Không thể phát audio.'))
              }
            >
              <Icon n={playing ? 'pause' : 'headset'} />
              {playing ? 'Dừng' : 'Nghe'}
            </button>
            <div className="wave48" aria-hidden>
              {Array.from({ length: 44 }, (_, i) => (
                <i
                  key={i}
                  style={{
                    height:
                      5 + 23 * Math.abs(Math.sin(i * 1.8) * Math.cos(i * 0.24)),
                  }}
                />
              ))}
            </div>
          </div>
        ) : (
          <small>
            {audio ? 'Chưa tải được audio' : 'MP3, WAV · Tối đa 50 MB'}
          </small>
        )}
        {update && (
          <>
            <div className="flex48">
              <button className="b48" onClick={() => upload('audio')}>
                <Icon n="mic" />
                {audio ? 'Thay audio' : 'Thêm audio'}
              </button>
              <button className="b48" onClick={() => ref.current?.showModal()}>
                <Icon n="layers" />
                Quản lý tệp
              </button>
            </div>
            <dialog ref={ref}>
              <h2>Học liệu</h2>
              <p>Ảnh áp dụng cho câu đang chọn. Audio dùng chung trong nhóm.</p>
              <div className="flex48">
                {(['image', 'audio'] as const).map((k) => (
                  <button
                    key={k}
                    className="b48"
                    disabled={!(k === 'image' ? image : audio)}
                    onClick={() => {
                      ref.current?.close();
                      update(k, null);
                    }}
                  >
                    Gỡ {k === 'image' ? 'ảnh' : 'audio'}
                  </button>
                ))}
                <button
                  className="btn solid"
                  onClick={() => ref.current?.close()}
                >
                  Đóng
                </button>
              </div>
            </dialog>
          </>
        )}
      </div>
    </div>
  );
}
