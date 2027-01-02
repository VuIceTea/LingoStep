'use client';
import { useState, useEffect, useCallback } from 'react';
import { PiHardDriveLight, PiCheckCircleLight, PiFloppyDiskLight } from 'react-icons/pi';
import './storage.css';
type Disk = {
  drive: string;
  total: number | null;
  free: number | null;
  local: number | null;
};
const names = {
  backups: 'Sao lưu và lịch sử',
  chat: 'Tệp chat cục bộ',
  monitor: 'Giám sát',
  db: 'PostgreSQL',
  media: 'Kho media',
};
type Data = {
  selected: string;
  disks: Disk[];
  usage: Record<keyof typeof names, number | null>;
};
const endpoint = '/api/auth/admin-storage';
function bytes(n: number | null) {
  if (n === null) return 'Chưa đo được';
  let i = 0;
  while (n >= 1024 && i < 4) {
    n /= 1024;
    i++;
  }
  return (
    n.toLocaleString('vi-VN', { maximumFractionDigits: 2 }) +
    ' ' +
    ['B', 'KB', 'MB', 'GB', 'TB'][i]
  );
}
export default function Storage({ editable = false }: { editable?: boolean }) {
  const [data, set] = useState<Data>(),
    [choice, pick] = useState(''),
    [msg, tell] = useState(''),
    [busy, wait] = useState(false);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const r = await fetch(endpoint, { cache: 'no-store', signal });
      if (!r.ok) throw Error();
      const d = await r.json();
      if (!signal?.aborted) set(d);
    } catch {
      if (!signal?.aborted) tell('Không tải được dữ liệu ổ đĩa.');
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    const timer = setInterval(() => void refresh(controller.signal), 45000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [refresh]);
  async function save() {
    wait(true);
    tell('');
    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ drive: choice }),
      });
      if (!r.ok) {
        const d = await r.json();
        throw Error(
          typeof d.message === 'string' ? d.message : 'Không thể lưu lựa chọn.',
        );
      }
      set((old) => old && { ...old, selected: choice });
      tell('Đã chọn ổ ' + choice + ' cho các bản sao lưu mới.');
      pick('');
      await refresh();
    } catch (e) {
      tell((e as Error).message);
    } finally {
      wait(false);
    }
  }
  if (!data)
    return (
      <section className="box storage33">
        {msg || 'Đang đo dung lượng lưu trữ…'}
      </section>
    );
  const items = Object.keys(names) as (keyof typeof names)[],
    partial = items.some((k) => data.usage[k] === null);
  return (
    <section className="box storage33">
      <div className="top33">
        <h2>{editable ? 'Chọn ổ lưu bản sao' : 'Dung lượng từng ổ đĩa'}</h2>
        {editable ? (
          <button
            className="btn solid"
            disabled={!choice || choice === data.selected || busy}
            onClick={save}
          >
            <PiFloppyDiskLight />
            {busy ? 'Đang lưu…' : 'Lưu ổ đĩa'}
          </button>
        ) : (
          <a href="/admin/settings#storage">Cài đặt lưu trữ →</a>
        )}
      </div>
      <p>
        Ổ đang lưu bản sao <b>{data.selected}</b>.{' '}
        {editable
          ? 'Thay đổi áp dụng cho bản sao mới. Các bản cũ vẫn được khôi phục từ ổ ban đầu.'
          : 'Số liệu ổ đĩa bao gồm cả hệ điều hành và ứng dụng khác.'}
      </p>
      <div className="drives33">
        {data.disks.map((d) => {
          const pct =
              d.total && d.free !== null
                ? Math.round((1 - d.free / d.total) * 1000) / 10
                : null,
            selected = (choice || data.selected) === d.drive;
          return (
            <button
              type="button"
              disabled={!editable || busy || !d.total}
              key={d.drive}
              aria-pressed={selected}
              onClick={() => {
                pick(d.drive);
                tell('');
              }}
            >
              <span>
                <PiHardDriveLight />Ổ {d.drive}
                {selected && <PiCheckCircleLight />}
              </span>
              <span>
                <b>{pct === null ? '—' : pct.toLocaleString('vi-VN') + '%'}</b>{' '}
                {bytes(
                  d.total !== null && d.free !== null ? d.total - d.free : null,
                )}{' '}
                / {bytes(d.total)}
              </span>
              <i>
                <i
                  style={{
                    width: (pct ?? 0) + '%',
                    background: (pct ?? 0) >= 85 ? '#d0374a' : '#009d7e',
                  }}
                />
              </i>
              <span>
                Còn trống <b>{bytes(d.free)}</b>
              </span>
              <span>
                Tệp LingoStep <b>{bytes(d.local)}</b>
              </span>
            </button>
          );
        })}
      </div>
      {msg && <p role="status">{msg}</p>}
      <div className="top33">
        <h2>Dữ liệu LingoStep {partial ? 'đã đo được' : ''}</h2>
        <b>{bytes(items.reduce((sum, k) => sum + (data.usage[k] ?? 0), 0))}</b>
      </div>
      <div className="usage33">
        {items.map((k) => (
          <div key={k}>
            {names[k]}
            <b>{bytes(data.usage[k])}</b>
          </div>
        ))}
      </div>
      <p>
        Tệp theo ổ gồm bản sao, lịch sử, giám sát và tệp chat cục bộ. Tổng dữ
        liệu tính thêm PostgreSQL và toàn bộ bucket media, không tính mã nguồn.
        Các dịch vụ này có thể nằm trên máy khác.
      </p>
    </section>
  );
}
