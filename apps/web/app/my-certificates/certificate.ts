export type Certificate = {
  id: string;
  public_code: string;
  issued_at: string;
  status: string;
  revoked_at: string | null;
  exam_type: { name: string; code: string };
  recipient_name: string | null;
  course_title: string | null;
  signature_valid: boolean;
};
export const tabs = [
  'Tất cả',
  'Đã xác thực',
  'Chờ xác thực',
  'Đã thu hồi',
  'Không xác thực được',
];
export function state(c: Certificate) {
  if (c.revoked_at || c.status === 'revoked') return 3;
  if (!c.signature_valid) return 4;
  return c.status === 'anchored' ? 1 : c.status === 'pending_anchor' ? 2 : 4;
}
export function theme(c: Certificate) {
  return c.exam_type.code === 'TOEIC'
    ? ['#006e59', '#daf2e9']
    : c.exam_type.code === 'IELTS'
      ? ['#4943a0', '#ebeaff']
      : ['#98501e', '#ffeedb'];
}
export function issued(c: Certificate) {
  return new Date(c.issued_at).toLocaleDateString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}
function escapeText(s: string) {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}
export function imageUrl(c: Certificate) {
  const name = escapeText(c.recipient_name || '—'),
    title = escapeText(c.course_title || '—'),
    code = c.public_code,
    ink = theme(c)[0],
    date = issued(c),
    notice = state(c) === 1 ? '' : tabs[state(c)].toUpperCase();
  const svg = () => {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 600" font-family="Arial" text-anchor="middle" fill="${ink}">
<rect width="900" height="600" fill="#fffef9"/>
<path d="M0 0H330Q74 42 0 289ZM900 600H570Q826 558 900 311Z"/>
<g stroke="#ca9b46" fill="none">${Array.from({ length: 16 }, (_, i) => `<path d="M0 ${320 - i * 10}Q${65 + i * 5} 36 ${365 - i * 10} 0 M900 ${280 + i * 10}Q${835 - i * 5} 564 ${535 + i * 10} 600"/>`).join('')}<rect x="25" y="25" width="850" height="550" stroke-width="2"/></g>
<text x="450" y="91" font-size="33" font-weight="bold">Lingo<tspan fill="#009675">Step</tspan></text>
<text x="450" y="177" font-family="Georgia" font-size="64" letter-spacing="6">CHỨNG CHỈ</text>
<text x="450" y="220" font-size="21" letter-spacing="5">HOÀN THÀNH KHÓA HỌC</text>
<path stroke="#cfad63" stroke-width="2" d="M317 252h120m26 0h120"/><path fill="#cfad63" d="M450 244l8 8-8 8-8-8z"/>
<text x="450" y="333" font-family="Georgia" font-style="italic" font-size="${Math.min(66, 1170 / Math.max(1, Array.from(c.recipient_name || '').length))}">${name}</text>
<text x="450" y="395" font-size="${Math.min(33, 1250 / Math.max(1, Array.from(c.course_title || '').length))}" font-weight="bold">${title}</text>
<text x="257" y="495" font-size="20">Ngày cấp</text><text x="257" y="530" font-size="23">${date}</text>
<text x="610" y="479" font-size="20">Mã chứng chỉ</text><g font-family="monospace" font-size="15"><text x="610" y="504">${escapeText(code.slice(0,16))}</text><text x="610" y="524">${escapeText(code.slice(16))}</text></g>
<g transform="translate(450 492)"><path d="M-36 22l-14 54 23-10 15 15 12-55 12 55 15-15 23 10-14-54z"/><circle r="54" fill="#d4a344"/><circle r="46" fill="#f9d684" stroke="#fff6c9" stroke-width="4"/><path fill="#ab7120" d="M0-30l9 20 23 1-18 16 6 22L0 17l-20 12 6-22-18-16 23-1z"/></g>
<text x="450" y="56" font-size="12" letter-spacing="3">${notice}</text></svg>`;
  };

  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg());
}

