const paths = {
  flag: 'M5 22V4q4-3 8 0t8 0v11q-4 3-8 0t-8 0',
  back: 'M21 12H3m7-7-7 7 7 7',
  expand: 'M9 3H3v6M15 3h6v6M3 15v6h6m6 0h6v-6',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  cloud: 'M7 18H6a5 5 0 0 1-1-10 7 7 0 0 1 13 1 5 5 0 0 1 0 9h-1M9 15l3 3 5-6',
  send: 'M3 4l18 8-18 8 3-8zM6 12h15',
  arrow: 'M3 12h18m-7-7 7 7-7 7',
  cup: 'M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2q0 7 5 7m11-7h4q0 7-5 7M12 15v5m-5 1h10',
  check: 'M5 12l4 4L20 5',
  target: 'M21 12a9 9 0 1 1-9-9M17 12a5 5 0 1 1-5-5M12 12l9-9m-4 0v4h4',
  close: 'M6 6l12 12M6 18 18 6',
  listen: 'M3 14v-3a9 9 0 0 1 18 0v3M3 13h4v7H5q-2 0-2-2zm18 0h-4v7h2q2 0 2-2Z',
  read: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5Q16 3 12 6v14',
  write: 'M4 20l5-1L21 7l-4-4L5 15zM14 6l4 4',
  speak: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 10v2a7 7 0 0 0 14 0v-2M12 19v3',
  full: 'M5 4h14v17H5zM9 2h6v4H9zM9 13l2 2 4-5',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  mark: 'M6 3h12v18l-6-4-6 4z',
  users:
    'M10 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M1 20v-2a6 5 0 0 1 12 0v2M15 4q7 3 0 7m2 3q5 1 5 6',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1',
  down: 'M6 9l6 6 6-6',
  history: 'M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l3 2',
};
const art = {
  listen: (
    <>
      <path d="M5 14v-1a11 11 0 0 1 22 0v1" strokeWidth="2.8" />
      <rect
        x="3"
        y="13"
        width="7"
        height="13"
        rx="3.5"
        fill="white"
        stroke="none"
      />
      <rect
        x="22"
        y="13"
        width="7"
        height="13"
        rx="3.5"
        fill="white"
        stroke="none"
      />
      <path d="M13 18v4m3-7v10m3-8v6" stroke="#9dffdb" />
    </>
  ),
  read: (
    <>
      <path
        fill="white"
        opacity=".58"
        stroke="none"
        d="M3 6Q10 5 15 9v17Q9 22 3 23Z"
      />
      <path fill="white" stroke="none" d="M29 6Q22 5 17 9v17q6-4 12-3Z" />
      <path d="M2 10v15q8-1 14 3 6-4 14-3V10" strokeWidth="1.5" />
      <path d="M20 13l5-1m-5 5 5-1" stroke="#7761cd" strokeWidth="1.6" />
    </>
  ),
  full: (
    <>
      <rect
        x="5"
        y="5"
        width="22"
        height="24"
        rx="5"
        fill="#fff"
        opacity=".45"
        stroke="none"
      />
      <rect
        x="8"
        y="6"
        width="16"
        height="21"
        rx="3"
        fill="white"
        stroke="none"
      />
      <rect
        x="12"
        y="3"
        width="8"
        height="5"
        rx="2"
        fill="#ffce89"
        stroke="#c75a26"
        strokeWidth="1.4"
      />
      <path d="m12 16 3 3 5-6" stroke="#c75a26" strokeWidth="2.6" />
    </>
  ),
  write: (
    <>
      <path d="m7 19 13-13 6 6-13 13-8 2z" fill="white" stroke="none" />
      <path
        d="m21 5 2-2q2-2 4 0l2 2q2 2 0 4l-2 2Z"
        fill="#ffe1ac"
        stroke="none"
      />
      <path d="m7 19 6 6m-1-6 9-9" stroke="#826bd8" strokeWidth="1.6" />
      <path d="M18 27h10" />
    </>
  ),
  speak: (
    <>
      <rect
        x="11"
        y="3"
        width="10"
        height="17"
        rx="5"
        fill="white"
        stroke="none"
      />
      <path d="M7 14a9 9 0 0 0 18 0M16 23v5m-4 0h8" strokeWidth="2.4" />
      <path d="M11 9h4m-4 4h4" stroke="#7961ce" />
    </>
  ),
};

export function icon(k: keyof typeof paths) {
  return (
    <svg
      width="18"
      height="18"
      aria-hidden
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    >
      <path d={paths[k]} />
    </svg>
  );
}
export function badge(k: keyof typeof art) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {art[k]}
    </svg>
  );
}
