export const pictures = [
  'campus',
  'writing',
  'office',
  'foundation',
  'listening',
  'essay',
  'flashcard',
].map((x) => '/home/' + x + '.webp');
const banners = [
  [
    'Tổng quan',
    'Học tiếng Anh cùng LingoStep',
    'Học từng chút,',
    'tiến thật xa.',
    'Luyện thi IELTS, TOEIC và ôn từ vựng mỗi ngày. Chọn bài học phù hợp với mục tiêu của bạn.',
    'Khám phá khóa học',
    '/courses',
    '0',
  ],
  [
    'IELTS Writing',
    'IELTS Writing Task 2',
    'Viết có ý,',
    'lập luận rõ.',
    'Tập phân tích đề, lập dàn ý và viết từng đoạn cho IELTS Writing Task 2.',
    'Học IELTS',
    '/courses',
    '1',
  ],
  [
    'TOEIC',
    'TOEIC Listening & Reading',
    'Nghe rõ hơn,',
    'đọc tự tin hơn.',
    'Luyện nghe hội thoại và đọc email qua các tình huống nơi làm việc.',
    'Luyện TOEIC',
    '/courses',
    '2',
  ],
].map(([name, tag, title, accent, desc, cta, url, i]) => ({
  name,
  tag,
  title,
  accent,
  desc,
  cta,
  url,
  img: pictures[Number(i)],
  on: true,
}));
export const meta = [
  ['Banner chính', 'media', '#008566', 'Banner đầu trang', ''],
  [
    'Lối tắt học tập',
    'grid',
    '#7750d6',
    'Bạn muốn học gì hôm nay?',
    'Khóa học, Luyện thi, Flashcard',
  ],
  [
    'Khóa học nổi bật',
    'book',
    '#2872cc',
    'Khám phá khóa học',
    'TOEIC 650+ Listening & Reading, IELTS Writing Task 2, Tiếng Anh nền tảng',
  ],
  [
    'Thư viện đề thi',
    'test',
    '#df7816',
    'Thư viện đề thi',
    'TOEIC Test 01, IELTS Reading, TOEIC Mini Test',
  ],
  [
    'Flashcard',
    'cards',
    '#c84070',
    'Ôn từ vựng mỗi ngày',
    'Từ vựng TOEIC, IELTS Academic, Tiếng Anh giao tiếp',
  ],
  [
    'Kêu gọi đăng ký',
    'bolt',
    '#008367',
    'Sẵn sàng cho bài học đầu tiên?',
    'Bắt đầu miễn phí',
  ],
];
const areas = meta.map(([, sym, , title, items], i) => ({
  sym,
  title,
  items,
  on: i !== 4,
  desc: i === 5 ? 'Tạo tài khoản để lưu tiến độ học và xem lại câu sai.' : '',
  url: ['', '/courses', '/courses', '/tests', '/flashcards', '/register'][i],
}));
export const initial = { banners, areas };
export type Content = typeof initial;
export type Slide = Content['banners'][number];
export type Area = Content['areas'][number];
export function palette(img: string) {
  return img === pictures[1]
    ? ['#f3eaff', '#7046b3']
    : img === pictures[2]
      ? ['#fff1d9', '#bc520d']
      : ['#e0f7ee', '#008466'];
}
