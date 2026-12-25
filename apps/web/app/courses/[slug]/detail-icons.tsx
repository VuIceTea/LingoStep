const paths = {
  pause: 'M8 5v14M16 5v14',
  full: 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
  note: 'M4 20l5-1L21 7l-4-4L5 15zM14 6l4 4',
  back: 'M21 12H4m6-6-6 6 6 6',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1',
  case: 'M3 8h18v12H3zM8 8V4h8v4M3 12q9 4 18 0M12 12v4',
  book: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5Q16 3 12 6v14',
  head: 'M3 14v-3a9 9 0 0 1 18 0v3M3 13h4v7H5q-2 0-2-2zm18 0h-4v7h2q2 0 2-2Z',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  target: 'M21 12a9 9 0 1 1-9-9M17 12a5 5 0 1 1-5-5M12 12l9-9m-4 0v4h4',
  check: 'm5 12 4 4L19 6',
  arrow: 'M3 12h17m-6-6 6 6-6 6',
  down: 'M6 9l6 6 6-6',
  play: 'M7 4l12 8-12 8Z',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
  quiz: 'M5 4h14v17H5zM9 2h6v4H9zM9 13l2 2 4-5',
  monitor: 'M2 4h20v13H2zM12 17v4M8 21h8',
};
export function icon(key: keyof typeof paths, size = 19) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <path d={paths[key]} />
    </svg>
  );
}
