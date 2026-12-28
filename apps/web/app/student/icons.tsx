const paths = {
  comment46: 'M4 4h16v13h-9l-6 4v-4H4zM8 9h8m-8 4h5',
  party44: 'M3 21 8 7l9 9zM7 12l5 5M5 16l3 3M12 8q3-1 2-5M16 10l5-5M17 13q3-2 5 0M19 2v1M21 17h1M9 2v1',

  add43: 'M15 21v-2a6 6 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M19 8v6m-3-3h6',
  shield42: 'M12 2 3 6v6q0 6 9 10 9-4 9-10V6zM8 12l3 3 5-6',
  lock42: 'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 15v2',
  done42: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12l3 3 7-7',
  bolt42: 'M14 2 4 14h7l-1 8 10-12h-7z',
  fire42: 'M12 2q8 6 5 10l3-2q4 12-8 12Q1 21 5 9l3 3q6-5 4-10z',
  cards: 'M8 5h13v16H8zM5 17H3V2h12M11 10h7m-7 5h4',
  cap: 'M2 9l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6M22 9v9',
  award: 'M19 9a7 7 0 1 1-14 0 7 7 0 0 1 14 0M7 14l-1 8 6-3 6 3-1-8M9 9l2 2 4-4',
  sliders: 'M3 7h4m6 0h8M3 17h8m6 0h4M13 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M17 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  history: 'M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l3 2',
  power: 'M12 2v10M6 5a9 9 0 1 0 12 0',
  bell: 'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 20q2 3 4 0M12 2v1',
  down: 'm6 9 6 6 6-6',
  arrow: 'M3 12h17m-6-6 6 6-6 6',
  date: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M3 10h18M8 3v4m8-4v4M8 14h1m3 0h1m3 0h1m-9 3h1m3 0h1',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  check: 'm5 12 4 4L19 6',
  head: 'M3 14v-3a9 9 0 0 1 18 0v3M3 13h4v7H5q-2 0-2-2zm18 0h-4v7h2q2 0 2-2Z',
  menu: 'M3 6h18M3 12h18M3 18h18',
  mail: 'M3 5h18v14H3ZM3 6l9 7 9-7',
  next: 'm9 6 6 6-6 6',
  edit: 'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
  book: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5Q16 3 12 6v14',
  user: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a8 6 0 0 1 16 0v2',
  out: 'M10 3H4v18h6m-1-9h12m-5-5 5 5-5 5',
  chart: 'M5 20v-7m7 7V4m7 16V9',
  close: 'M5 5l14 14M19 5 5 19',
};
export function Fire() {
  return (
    <svg viewBox="0 0 70 82" width="62" aria-hidden="true">
      <defs>
        <linearGradient id="hot" x2=".3" y2="1">
          <stop stopColor="#ffac31" />
          <stop offset="1" stopColor="#ff5424" />
        </linearGradient>
      </defs>
      <path
        fill="url(#hot)"
        d="M31 1Q49 11 51 32Q57 29 58 20C87 63 54 81 34 81 6 81-11 50 13 25Q12 35 19 38C30 26 36 16 31 1"
      />
      <path
        fill="#ffda52"
        d="M34 36C38 50 53 52 49 67 46 82 22 82 19 66Q16 58 25 48L26 56Q36 46 34 36"
      />
    </svg>
  );
}
export function Icon({
  name,
  size = 19,
}: {
  name: keyof typeof paths;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
