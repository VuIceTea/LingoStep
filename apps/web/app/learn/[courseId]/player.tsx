'use client';
import { useRef, useState, useEffect, type CSSProperties } from 'react';
import { request } from '../../student/client';
import { icon as i } from '../../courses/[slug]/detail-icons';

export function clock(t: number) {
  const s = Math.max(0, Math.floor(t));
  return (
    String(Math.floor(s / 60)).padStart(2, '0') +
    ':' +
    String(s % 60).padStart(2, '0')
  );
}
export function Player({
  path,
  kind,
  poster,
  title,
  badge,
  chapter,
}: {
  path: string;
  kind?: string;
  poster: string;
  title: string;
  badge: string;
  chapter: number;
}) {
  const ref = useRef<HTMLVideoElement>(null),
    screen = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState(''),
    [error, warn] = useState(false),
    [playing, play] = useState(false),
    [started, start] = useState(false),
    [time, seek] = useState(0),
    [duration, length] = useState(0),
    [rate, speed] = useState(1),
    [mute, silence] = useState(false),
    [retry, reload] = useState(0);
  useEffect(() => {
    let live = true;
    if (kind)
      request<{ url: string }>(path + '/media-url')
        .then((r) => {
          if (live) setUrl(r.url);
        })
        .catch(() => {
          if (live) warn(true);
        });
    return () => {
      live = false;
    };
  }, [path, kind, retry]);
  const playable = kind === 'audio' || kind === 'video';
  function toggle() {
    const m = ref.current;
    if (!m) return;
    if (!m.paused) m.pause();
    else m.play().catch(() => warn(true));
  }
  return (
    <>
      <div
        id="screen8"
        className="box8"
        ref={screen}
        style={
          { '--poster': 'url(/home/' + poster + '.webp)' } as CSSProperties
        }
      >
        <div className="marker8">
          <b>{badge}</b>CHƯƠNG {String(chapter).padStart(2, '0')}
        </div>
        <h2>{title}</h2>
        {kind === 'image' && url && !error && (
          <img alt={title} src={url} onError={() => warn(true)} />
        )}
        {playable && url && !error && (
          <>
            <video
              playsInline
              preload="metadata"
              ref={ref}
              src={url}
              hidden={!started || kind === 'audio'}
              onClick={toggle}
              onLoadedMetadata={(e) =>
                length(
                  Number.isFinite(e.currentTarget.duration)
                    ? e.currentTarget.duration
                    : 0,
                )
              }
              onTimeUpdate={(e) => seek(e.currentTarget.currentTime)}
              onPlay={() => {
                play(true);
                start(true);
              }}
              onPause={() => play(false)}
              onEnded={() => {
                start(false);
                play(false);
              }}
              onError={() => warn(true)}
            />
            {!playing && (
              <button id="big8" aria-label="Phát bài giảng" onClick={toggle}>
                {i('play')}
              </button>
            )}
            <div className="controls8">
              <input
                type="range"
                min="0"
                max={duration}
                step=".1"
                value={time}
                aria-label="Tua bài giảng"
                onChange={(e) => {
                  ref.current!.currentTime = +e.target.value;
                  seek(+e.target.value);
                }}
              />
              <div className="r8 spread8">
                <div className="r8">
                  <button
                    aria-label={playing ? 'Tạm dừng' : 'Phát'}
                    onClick={toggle}
                  >
                    {i(playing ? 'pause' : 'play')}
                  </button>
                  <time>
                    {clock(time)} / {clock(duration)}
                  </time>
                </div>
                <div className="r8">
                  <button
                    aria-label={mute ? 'Bật tiếng' : 'Tắt tiếng'}
                    onClick={() => {
                      ref.current!.muted = !mute;
                      silence(!mute);
                    }}
                  >
                    <svg
                      width="19"
                      height="19"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="M3 9h4l5-4v14l-5-4H3z" />
                      <path
                        d={
                          mute
                            ? 'M16 9l6 6m0-6-6 6'
                            : 'M16 8q4 4 0 8M19 5q7 7 0 14'
                        }
                      />
                    </svg>
                  </button>
                  <button
                    aria-label="Tốc độ phát"
                    onClick={() => {
                      const v = rate === 2 ? 0.75 : rate + 0.25;
                      ref.current!.playbackRate = v;
                      speed(v);
                    }}
                  >
                    {rate}×
                  </button>
                  <button
                    aria-label="Toàn màn hình"
                    onClick={() =>
                      document.fullscreenElement
                        ? document.exitFullscreen()
                        : screen.current?.requestFullscreen?.()
                    }
                  >
                    {i('full')}
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
      {error && (
        <p role="alert">
          Chưa tải được tệp bài học.{' '}
          <button
            onClick={() => {
              warn(false);
              setUrl('');
              play(false);
              start(false);
              reload(retry + 1);
            }}
          >
            Thử lại
          </button>
        </p>
      )}
    </>
  );
}
