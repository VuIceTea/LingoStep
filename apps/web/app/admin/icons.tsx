'use client';
import {SiteLogo} from '../site';
const icons = {
 phone34:'M6 2h12v20H6zM10 18h4',tablet34:'M4 2h16v20H4zM11 18h2',logout34:'M10 3H4v18h6M9 12h12m-5-5 5 5-5 5',
 history30:'M3 5v5h5M3 10a9 9 0 1 1 2 8M12 7v6l4 2',
 flash28:'M14 2 4 14h7l-1 8 10-13h-7z',
promo:'M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4zM9 15l6-6M9 9h.2M15 15h.2',
receipt24:'M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2zM9 9h6m-6 5h4',clock24:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',return24:'M9 4 3 10l6 6M3 10h11a6 6 0 0 1 0 12h-3',
trend23:'M3 4v16h18M6 15l5-6 4 3 6-8m-5 0h5v5',
cal23:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18',
cash23:'M20 7H5a2 2 0 0 1 0-4h13v4M3 5v14q0 2 2 2h15V7m1 5h-6v4h6z',
  send:'M21 3L3 10l8 3 3 8 7-18ZM11 13 21 3',
  screen:'M3 4h18v13H3zM8 21h8M12 17v4',

  chain: 'M9 15l6-6M8 17l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0M16 7l1-1a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0',
  revoke: 'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0M5 5l14 14',
  layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',pause:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M9 8v8M15 8v8',star46:'M12 2l3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5 1.2-7-5-5 7-1z',headset:'M3 16v-4a9 9 0 0 1 18 0v4M3 13h5v7H5a2 2 0 0 1-2-2zM21 13h-5v7h3a2 2 0 0 0 2-2z',globe:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M2 12h20M12 2c-6 6-6 14 0 20 6-6 6-14 0-20',mic:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6',
grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',list:'M3 6h2m4 0h12M3 12h2m4 0h12M3 18h2m4 0h12',folder:'M3 5h7l2 3h9v12H3zM3 10h18',disk:'M3 13l3-9h12l3 9v7H3zM3 13h18M6 16h2m8 0h1',sound:'M3 10v4M7 6v12M12 3v18M17 7v10M21 10v4',filter:'M3 7h5m4 0h9M3 17h10m4 0h4M8 4v6h4V4zM13 14v6h4v-6z',

drag:'M9 5h.1M15 5h.1M9 12h.1M15 12h.1M9 19h.1M15 19h.1',play:'M7 4L20 12L7 20Z',video:'M3 5h13v14H3zM16 10l5-3v10l-5-3',paper:'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6M9 16h5',upload:'M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6',rise:'M5 15l7-7 7 7',del:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  create:'M12 4v16M4 12h16',archive:'M3 4h18v5H3zM5 9v11h14V9M10 13h4',
  plus: 'M10 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M1 21v-2a6 5 0 0 1 12 0v2M18 7v10m-5-5h10',
  sort: 'M8 20V4L4 8m12-4v16l4-4',
  reset: 'M3 4v6h6M3 10a9 9 0 1 1 1 7',
  check: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
  time: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2',
  lock: 'M6 10h12q2 0 2 2v8q0 2-2 2H6q-2 0-2-2v-8q0-2 2-2M7 10V7a5 5 0 0 1 10 0v3M12 15v2',
  shield: 'M12 2 3 6v6q1 7 9 10 8-3 9-10V6zM8 12l3 3 5-6',
  eye: 'M2 12q10-16 20 0-10 16-20 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  more: 'M5 12h.1m6.9 0h.1m6.9 0h.1',
  prev: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  edit: 'M4 20l5-1L21 7l-4-4L5 15zM14 6l4 4',
  online: 'M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M2 21v-2q0-6 10-5m2 3 3 3 6-7',
  home: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  users:
    'M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M2 21v-2a8 6 0 0 1 16 0v2M17 4q6 4 0 8m2 3q3 1 3 6',
  book: 'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
  test: 'M9 5H5v17h14V5h-4M9 3h6v4H9zM8 12h8m-8 4h6',
  cards: 'M4 16 2 6l14-3 1 3M7 9h15v12H7zM11 13h7m-7 4h4',
  award:
    'M19 9a7 7 0 1 1-14 0 7 7 0 1 1 14 0M8 15l-2 7 6-3 6 3-2-7M9 9l2 2 4-4',
  bell: 'M5 10a7 7 0 0 1 14 0q0 5 2 7H3q2-2 2-7M10 21h4M12 2v1',
  chart: 'M4 3v17h17M9 15v-5m5 5V5m5 10V8',
  flag: 'M5 22V4q4-3 8 0t7 0v11q-4 2-7 0t-8 0',
  settings:
    'M10 2h4l1 3 3 1 3-1 2 4-3 3 3 3-2 4-3-1-3 1-1 3h-4l-1-3-3-1-3 1-2-4 3-3-3-3 2-4 3 1 3-1zM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  exit: 'M11 4H3v17h17v-8M14 3h7v7M21 3 10 14',
  search: 'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
  cal: 'M4 5h16q1 0 1 2v13q0 1-2 1H5q-2 0-2-2V7q0-2 1-2M7 3v4m10-4v4M3 10h18M8 15h2m4 0h2',
  down: 'M6 9l6 6 6-6',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  up: 'M3 17l6-6 4 4 8-9m-6 0h6v6',
  menu: 'M3 6h18M3 12h18M3 18h18',
  close: 'M6 6l12 12M18 6 6 18',
  cap: 'M1 9l11-6 11 6-11 6zM5 12v5q7 6 14 0v-5m3-2v7',
  media: 'M3 4h18v16H3zM3 16l5-5 5 5 3-3 5 5M15 8h1',
};
export type SymbolName = keyof typeof icons;
export function Icon({ n }: { n: SymbolName }) {
  return (
    <svg className="i" aria-hidden="true" viewBox="0 0 24 24">
      <path d={icons[n]} />
    </svg>
  );
}
export function Logo() {
  return (
    <div className="brand"><SiteLogo admin/>
    </div>
  );
}
export const colors = [
    '#008c6b',
    '#7752db',
    '#ee761c',
    '#257fcf',
    '#d64c82',
    '#6a8b44',
  ],
  tints = ['#dbf7ec', '#f0eaff', '#fff0df', '#e5f2ff'];
const glyphs = [
  <g key="student">
    <path
      fill="currentColor"
      fillOpacity=".22"
      d="M4 10 16 4l12 6-12 6zM6 27q10-12 20 0z"
    />
    <path d="m3 10 13-6 13 6-13 6zM27 11v7M10 14v2a6 6 0 0 0 12 0v-2M6 28q2-5 6-5l4 4 4-4q4 0 6 5" />
    <circle cx="27" cy="19" r="1" fill="currentColor" />
  </g>,
  <g key="course">
    <rect
      x="3"
      y="5"
      width="26"
      height="19"
      rx="4"
      fill="currentColor"
      fillOpacity=".14"
    />
    <path d="M10 28h12M16 24v4M4 20h24" />
    <path d="m13 10 7 4-7 4z" fill="currentColor" strokeWidth="1.3" />
  </g>,
  <g key="exam">
    <path
      d="M11 6H7q-2 0-2 3v17q0 2 2 2h14q2 0 2-2v-3M19 6h2q2 0 2 2"
      fill="currentColor"
      fillOpacity=".11"
    />
    <rect x="10" y="3" width="9" height="6" rx="2" />
    <path d="m9 15 2 2 4-5M9 22h4" />
    <path
      d="m16 23 1-5 9-9 4 4-9 9zM24 11l4 4"
      fill="currentColor"
      fillOpacity=".24"
    />
  </g>,
  <g key="cert">
    <rect
      x="3"
      y="5"
      width="26"
      height="18"
      rx="3"
      fill="currentColor"
      fillOpacity=".1"
    />
    <path d="M8 11h14M8 15h6M8 19h4M19 22l-1 7 4-2 4 2-1-7" fill="#fff" />
    <circle cx="22" cy="19" r="5.5" fill="currentColor" />
    <path d="m19.8 19 1.6 1.5 3-3.3" stroke="white" strokeWidth="1.6" />
  </g>,
];
export function StatIcon({ index: i }: { index: number }) {
  return (
    <div
      className="ico stat14"
      style={{ color: colors[i], background: tints[i] }}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 32 32"
        stroke="currentColor"
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {glyphs[i]}
      </svg>
    </div>
  );
}
