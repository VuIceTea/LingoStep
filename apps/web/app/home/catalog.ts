export const catalog = [
  {
    type: 'IELTS',
    title: 'IELTS Foundation',
    summary: 'Làm quen 4 kỹ năng',
    description:
      'Luyện nghe ý chính, đọc tìm thông tin, viết đoạn văn và tập trả lời các chủ đề quen thuộc.',
    cover: '/home/foundation.webp',
  },
  {
    type: 'TOEIC',
    title: 'TOEIC Listening & Reading',
    summary: 'Luyện kỹ năng nghe và đọc',
    description:
      'Luyện mô tả tranh, nghe hội thoại và đọc email trong môi trường công việc.',
    cover: '/home/listening.webp',
  },
  {
    type: 'IELTS',
    title: 'IELTS Writing Task 2',
    summary: 'Viết bài luận theo chủ đề',
    description: 'Phân tích đề, lập dàn ý và phát triển luận điểm bằng ví dụ.',
    cover: '/home/essay.webp',
  },
  {
    type: 'TOEIC',
    title: 'TOEIC Mini Test 01',
    summary: '30 câu · 30 phút',
    description:
      '15 câu nghe và 15 câu đọc. Đồng hồ bắt đầu khi bạn xác nhận làm bài.',
  },
  {
    type: 'IELTS',
    title: 'IELTS Academic Reading 01',
    summary: '40 câu · 60 phút',
    description: '3 bài đọc với câu hỏi trắc nghiệm và điền từ.',
  },
];
export const words = [
  ['journey', 'hành trình'],
  ['improve', 'cải thiện'],
  ['confident', 'tự tin'],
];
export type OpenPanel = (key: string) => void;
