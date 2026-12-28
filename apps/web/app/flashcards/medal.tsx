import { useId } from 'react';
const palette = [
  ['#50dca9', '#008064'],
  ['#ffb84c', '#ec511e'],
  ['#ad91ff', '#663ed8'],
  ['#ffda65', '#db840e'],
  ['#6ccaff', '#246bcf'],
  ['#ff8da7', '#d83761'],
  ['#ffb455', '#e46616'],
  ['#66c5ee', '#2455c5'],
];
const marks = {
  leaf: 'M50 61Q21 39 69 27Q74 66 50 61Z M39 68L60 40',
  fire: 'M48 25Q68 38 63 46L69 40Q76 65 50 67Q28 65 34 40L41 48Q50 43 48 25Z',
  book: 'M50 39Q40 32 30 35V61Q41 58 50 64Q59 58 70 61V35Q60 32 50 39V64',
  cup: 'M37 31H63V42Q63 56 50 56Q37 56 37 42Z M37 35H29Q29 49 39 49 M63 35H71Q71 49 61 49 M50 56V65 M40 65H60',
  star: 'M50 26L57 40L73 42L61 53L64 69L50 61L36 69L39 53L27 42L43 40Z',
  target:
    'M50 28a20 20 0 1 0 20 20 M50 38a10 10 0 1 0 10 10 M50 48L70 28M64 28H70V34',
  bolt: 'M55 25L33 52H48L44 69L67 41H53Z',
  gem: 'M29 42L39 31H61L71 42L50 66Z M29 42H71 M40 42L50 66L60 42L50 31Z',
};
export const info = {
  leaf: {
    index: 0,
    title: 'Khởi đầu',
    subtitle: 'Lượt ôn đầu tiên',
    unit: 'lượt',
    description: 'Hoàn thành lần ôn Flashcard đầu tiên.',
  },
  fire: {
    index: 1,
    title: 'Bền bỉ 7 ngày',
    subtitle: '7 ngày liên tiếp',
    unit: 'ngày',
    description: 'Đạt mục tiêu Flashcard mỗi ngày trong 7 ngày liên tiếp.',
  },
  book: {
    index: 2,
    title: 'Vốn từ vững vàng',
    subtitle: 'Ghi nhớ 100 từ',
    unit: 'từ',
    description:
      'Trả lời đúng ít nhất 70% sau tối thiểu 3 lượt luyện tập cho mỗi từ trong 100 từ khác nhau.',
  },
  cup: {
    index: 3,
    title: 'Chuyên gia ôn tập',
    subtitle: '1.000 lượt ôn',
    unit: 'lượt',
    description:
      'Hoàn thành tổng cộng 1.000 lượt đánh giá Flashcard khi ôn tập.',
  },
  star: {
    index: 4,
    title: 'Chăm chỉ',
    subtitle: '100 lượt ôn',
    unit: 'lượt',
    description: 'Hoàn thành 100 lượt ôn Flashcard.',
  },
  target: {
    index: 5,
    title: 'Nhắm trúng đích',
    subtitle: '10 câu đúng liên tiếp',
    unit: 'câu',
    description: 'Trả lời đúng 10 câu liên tiếp trong một phiên luyện tập.',
  },
  bolt: {
    index: 6,
    title: 'Kỷ luật 30 ngày',
    subtitle: '30 ngày liên tiếp',
    unit: 'ngày',
    description: 'Đạt mục tiêu hằng ngày trong 30 ngày liên tiếp.',
  },
  gem: {
    index: 7,
    title: 'Chinh phục 500 từ',
    subtitle: 'Ghi nhớ 500 từ',
    unit: 'từ',
    description:
      'Đạt độ chính xác từ 70% sau ít nhất 3 lượt luyện tập cho từng từ trong 500 từ khác nhau.',
  },
};
export type Badge = {
  code: keyof typeof marks;
  value: number;
  goal: number;
  earnedOn: string | null;
};
export function Medal({ code }: { code: Badge['code'] }) {
  const id = useId();
  const [a, b] = palette[info[code].index];
  return (
    <svg aria-hidden="true" className="medal33" viewBox="0 0 100 112">
      <defs>
        <linearGradient id={id} x2=".4" y2="1">
          <stop stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
      </defs>
      <path
        fill={b}
        d="M32 64L13 106L31 100L40 111L50 78L61 111L70 100L88 106L68 64Z"
      />
      <path
        fill={a}
        d="M30 67L19 100L31 95L37 101L45 72M55 72L63 101L70 95L81 100L68 67"
      />
      <circle cx="50" cy="47" r="44" fill={'url(#' + id + ')'} />
      <circle
        cx="50"
        cy="47"
        r="38"
        fill="none"
        stroke="white"
        strokeOpacity=".62"
        strokeWidth="3"
      />
      <path
        fill="none"
        d={marks[code]}
        stroke="white"
        strokeWidth="4"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}
