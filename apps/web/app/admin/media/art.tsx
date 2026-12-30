import { useEffect, useState } from 'react';
import { type Asset, call, title } from './client';
import { Icon } from '../icons';
export function Artwork({ a, full = false }: { a: Asset; full?: boolean }) {
  const [src, set] = useState(''),
    [error, fail] = useState(false);
  useEffect(() => {
    if (a.kind === 'document' || (a.kind === 'audio' && !full)) return;
    const controller = new AbortController();
    call<{ url: string }>('preview', a.id, undefined, controller.signal)
      .then((r) => set(r.url))
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [a, full]);
  const s = Math.floor((a.duration_ms || 0) / 1000);
  return (
    <>
      {a.kind === 'document' ? (
        <div className="sheet">
          <b>{title(a).split('.').pop()?.toUpperCase()}</b>
          <i />
          <i />
          <i />
        </div>
      ) : a.kind === 'audio' ? (
        <>
          <div className="waveform">
            {Array.from({ length: 44 }, (_, i) => (
              <i
                key={i}
                style={{
                  height:
                    13 +
                    80 *
                      Math.abs(
                        Math.sin(i * 3.84 + a.id.charCodeAt(0)) *
                          Math.cos(i * 0.17),
                      ) +
                    '%',
                }}
              />
            ))}
          </div>
          {full && src && (
            <audio controls src={src} onError={() => fail(true)} />
          )}
        </>
      ) : src && !error ? (
        a.kind === 'video' ? (
          <video
            controls={full}
            muted={!full}
            playsInline
            preload="metadata"
            src={src}
            onError={() => fail(true)}
          />
        ) : (
          <img alt="" src={src} onError={() => fail(true)} />
        )
      ) : null}
      {error ? (
        <span
          style={{
            background: 'white',
            color: '#704747',
            padding: 6,
            zIndex: 2,
            fontSize: 12,
          }}
        >
          Không thể xem trước
        </span>
      ) : (
        !full &&
        (a.kind === 'audio' || a.kind === 'video') && (
          <>
            <span className="play45">
              <Icon n="play" />
            </span>
            {s > 0 && (
              <span className="duration">
                {Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}
              </span>
            )}
          </>
        )
      )}
    </>
  );
}
export const artClass = (a: Asset) =>
  'art ' +
  { video: 'vid', audio: 'wave', document: 'paper45', image: '' }[a.kind];
