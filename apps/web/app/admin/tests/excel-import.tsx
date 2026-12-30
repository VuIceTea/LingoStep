import { useRef, useState } from 'react';
import { Icon } from '../icons';
import './excel.css';
type Row = { line: number; values: string[]; errors: string[] };
type Result = { rows: Row[]; count: number; created: string[] };
const url = '/api/auth/admin-excel';
const kinds: Record<string, string> = {
  single: 'Một đáp án',
  multiple: 'Nhiều đáp án',
  fill_blank: 'Điền từ',
  essay: 'Tự luận',
};
function PreviewRow({ row }: { row: Row }) {
  const v = row.values;
  return (
    <details className={row.errors.length ? 'bad50' : ''}>
      <summary>
        <b>{row.line ? 'Dòng ' + row.line : 'Tệp'}</b>
        <span>
          {v[8] || v[1] || 'Kiểm tra tệp'}
          {row.errors.map((err, i) => (
            <small key={i}>{err}</small>
          ))}
        </span>
        <em>{row.errors.length ? 'Cần sửa' : kinds[v[7].toLowerCase()]}</em>
        <Icon n="down" />
      </summary>
      {v.length > 0 && (
        <div className="details50">
          <b>
            {v[0]} · {v[1]} · {v[3]} phút
          </b>
          <p>Slug: {v[2]}</p>
          <p>
            Part: {v[4]} · {v[5]} · Nhóm: {v[6]}
          </p>
          <p>
            {v[8]} ({v[16]} điểm)
          </p>
          {v.slice(9, 15).map(
            (a, i) =>
              a && (
                <p key={i}>
                  {'ABCDEF'[i]}. {a}
                </p>
              ),
          )}
          <strong>
            {v[7].toLowerCase() === 'essay'
              ? 'Part này sẽ được chấm thủ công.'
              : 'Đáp án: ' + v[15]}
          </strong>
          {v[17] && <p>Giải thích: {v[17]}</p>}
        </div>
      )}
    </details>
  );
}
export default function ExcelImport({ done }: { done: (n: number) => void }) {
  const modal = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null),
    [file, select] = useState<File>(),
    [result, set] = useState<Result>(),
    [busy, wait] = useState(''),
    [error, fail] = useState(''),
    [only, filter] = useState(false),
    [page, jump] = useState(0),
    [drag, hover] = useState(false);
  const errors = result?.rows.filter((r) => r.errors.length) ?? [],
    rows = only ? errors : (result?.rows ?? []);
  async function send(f: File, commit = false) {
    if (busy) return;
    fail('');
    select(f);
    filter(false);
    jump(0);
    if (!commit) set(undefined);
    if (
      !f.name.toLowerCase().endsWith('.xlsx') ||
      !f.size ||
      f.size > 2097152
    ) {
      fail('Chọn tệp .xlsx có dữ liệu, tối đa 2 MB.');
      return;
    }
    const form = new FormData();
    form.set('file', f, 'tests.xlsx');
    wait(commit ? 'Đang nhập đề…' : 'Đang kiểm tra dữ liệu…');
    try {
      const res = await fetch(
        url + '?action=' + (commit ? 'import' : 'preview'),
        { method: 'POST', body: form },
      );
      if (res.status === 401) location.replace('/login');
      if (!res.ok)
        throw Error(
          res.status === 409
            ? 'Dữ liệu đã thay đổi. Chọn lại tệp để kiểm tra.'
            : res.status === 413
              ? 'Tệp quá lớn.'
              : res.status === 403
                ? 'Bạn cần quyền quản trị.'
                : 'Không thể xử lý tệp. Kiểm tra kết nối và danh sách đề trước khi thử lại.',
        );
      const data: Result = await res.json();
      set(data);
      if (commit && data.created.length) {
        modal.current?.close();
        done(data.created.length);
      } else if (commit)
        fail('Chưa nhập đề nào. Hãy kiểm tra lại các dòng lỗi.');
    } catch (e) {
      fail((e as Error).message);
      set(undefined);
    } finally {
      wait('');
    }
  }
  return (
    <>
      <button
        className="btn white"
        onClick={() => {
          set(undefined);
          select(undefined);
          fail('');
          hover(false);
          modal.current?.showModal();
        }}
      >
        <Icon n="upload" />
        Nhập Excel
      </button>
      <dialog
        id="excel50"
        ref={modal}
        aria-labelledby="excelTitle"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <div className="head50">
          <h2 id="excelTitle">Nhập đề thi từ Excel</h2>
          <button
            aria-label="Đóng"
            disabled={!!busy}
            onClick={() => modal.current?.close()}
          >
            <Icon n="close" />
          </button>
        </div>
        <p>
          Mỗi dòng là một câu hỏi. Các dòng cùng kỳ thi và slug sẽ được ghép
          thành một đề mới.
        </p>
        <a className="template50" href={url} download="LingoStep-DeThi.xlsx">
          <Icon n="download" /> Tải file mẫu và hướng dẫn
        </a>
        <input
          ref={input}
          hidden
          type="file"
          accept=".xlsx"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void send(f);
          }}
        />
        <button
          disabled={!!busy}
          className={'file50 ' + (drag ? 'over50' : '')}
          onClick={() => input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            hover(true);
          }}
          onDragLeave={() => hover(false)}
          onDrop={(e) => {
            e.preventDefault();
            hover(false);
            const f = e.dataTransfer.files[0];
            if (f) void send(f);
          }}
        >
          <Icon n="paper" />
          <span>
            {file?.name || 'Kéo tệp vào đây hoặc bấm để chọn'}
            <small>.xlsx · Tối đa 2 MB, 25 đề và 1.000 câu hỏi</small>
          </span>
          <b>{file ? 'Đổi tệp' : 'Chọn tệp'}</b>
        </button>
        {error && <p role="alert">{error}</p>}
        {result && (
          <>
            <div className="head50">
              <h3>
                Xem trước · {result.count} đề ·{' '}
                {result.rows.filter((r) => r.values.length).length} câu
              </h3>
              <button
                className={'toggle50 ' + (only ? 'on50' : '')}
                disabled={!errors.length}
                onClick={() => {
                  filter(!only);
                  jump(0);
                }}
              >
                {only
                  ? 'Xem tất cả'
                  : errors.length
                    ? errors.length + ' lỗi · Lọc dòng lỗi'
                    : 'Hợp lệ'}
              </button>
            </div>
            {errors.length > 0 ? (
              <p role="alert">
                Sửa các dòng được đánh dấu trong Excel rồi chọn lại tệp. Chưa có
                đề nào được nhập.
              </p>
            ) : (
              <p>
                Bấm vào từng dòng để xem nội dung và đáp án.{' '}
                {result.rows.some((r) => r.values[7]?.toLowerCase() === 'essay')
                  ? 'Part có tự luận được chấm thủ công.'
                  : ''}
              </p>
            )}
            <div className="rows50" key={page + String(only)}>
              {rows.slice(page * 10, page * 10 + 10).map((r) => (
                <PreviewRow key={r.line} row={r} />
              ))}
            </div>
            {rows.length > 10 && (
              <div className="head50">
                <button
                  className="toggle50"
                  disabled={!page}
                  onClick={() => jump(page - 1)}
                >
                  Trang trước
                </button>
                {page + 1} / {Math.ceil(rows.length / 10)}
                <button
                  className="toggle50"
                  disabled={(page + 1) * 10 >= rows.length}
                  onClick={() => jump(page + 1)}
                >
                  Trang sau
                </button>
              </div>
            )}
          </>
        )}
        <div className="foot50">
          <span role="status">
            {busy || 'Chỉ tạo bản nháp, không ghi đè đề cũ.'}
          </span>
          <button
            className="btn solid"
            disabled={!file || !result?.count || !!busy || !!errors.length}
            onClick={() => file && send(file, true)}
          >
            <Icon n="check" />{' '}
            {result?.count && !errors.length
              ? 'Nhập ' + result.count + ' đề'
              : 'Xác nhận nhập'}
          </button>
        </div>
      </dialog>
    </>
  );
}
