const paths = {
  shield:'M12 2 3 6v6q1 7 9 10 8-3 9-10V6zM8 12l3 3 5-6',
  mute:'M3 3l18 18M6 6q-1 2-1 6l-2 5h14M10 20q2 3 4 0M10 4q9-2 9 10',
  flag:'M5 22V4q4-3 8 0t7 0v10q-3 3-7 0t-8 0',
  block:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M5 5l14 14',
  pin:'M14 3l7 7-3 1-4 5v4L4 10h4l5-4zM9 15l-6 6',
  gallery:'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2M3 17l5-5 4 4 4-5 5 6M15 8h.1',
  bell: 'M5 17h14l-1-4V9a6 6 0 0 0-12 0v4zM10 20q2 3 4 0M12 2v1',
  down: 'M6 9l6 6 6-6',
  right: 'M9 6l6 6-6 6',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
  level: 'M5 20v-4M12 20V10M19 20V4',
  crown: 'M2 5l6 5 4-8 4 8 6-5-2 12H4zM5 21h14',
  user: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a8 6 0 0 1 16 0v2',
  plus: 'M15 21v-2a6 6 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M19 8v6m-3-3h6',
  sort: 'M7 20V4L3 8M7 4l4 4M17 4v16l-4-4m4 4 4-4',
  check: 'M4 12l5 5L20 6',
  x: 'M6 6l12 12M18 6L6 18',
  xp: 'M14 2 4 14h7l-1 8 10-12h-7z',
  fire: 'M12 2q8 6 5 10l3-2q4 12-8 12Q1 21 5 9l3 3q6-5 4-10z',
  medal:
    'M19 9a7 7 0 1 1-14 0 7 7 0 1 1 14 0M7 14l-1 8 6-3 6 3-1-8M9 9l2 2 4-4',
  reset: 'M3 4v6h6M3 10a9 9 0 1 1 1 7',
  users:
    'M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21v-1a8 6 0 0 1 16 0v1M17 4q6 3 0 7M19 15q4 2 3 6',
  edit: 'M13 4H5Q3 4 3 6V19Q3 21 5 21H18Q20 21 20 19V12M10 14l1-4L19 2l3 3-8 8z',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6M12 7v.1',
  clip: 'M21 11l-9 9a6 6 0 0 1-8-9l9-9a4 4 0 0 1 6 6L9 18a2 2 0 0 1-3-3l9-9',
  smile:
    'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 10h.1M16 10h.1M8 14q4 5 8 0',
  send: 'M21 3L3 10l8 3 3 8zM11 13L21 3',
  back: 'M20 12H4l7-7M4 12l7 7',
  read: 'M1 12l5 5L17 6M10 15l2 2L23 6',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  goal: 'M21 12a9 9 0 1 1-9-9M17 12a5 5 0 1 1-5-5M12 12l9-9M17 7V3M17 7h4',
};
export function icon(n: keyof typeof paths, w = 18) {
  return (
    <svg
      width={w}
      height={w}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={paths[n]} />
    </svg>
  );
}
