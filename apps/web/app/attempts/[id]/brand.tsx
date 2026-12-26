export function Brand() {
  return (
    <a className="logo" href="/tests">
      <svg viewBox="0 0 52 48" aria-hidden="true">
        <path
          d="M4 23Q0 0 6 3L19 10Q26 8 33 10L46 3Q52 0 48 23Q55 38 26 46Q-3 37 4 23"
          fill="#fa742a"
        />
        <path fill="#ffba77" d="M7 9 10 20 16 14M45 9 42 20 36 14" />
        <path
          fill="#fff7e6"
          d="M4 26Q14 19 26 32Q38 19 48 26Q47 39 26 44Q5 39 4 26"
        />
        <g fill="#17372f">
          <ellipse cx="16" cy="25" rx="2.6" ry="3.3" />
          <ellipse cx="36" cy="25" rx="2.6" ry="3.3" />
          <path d="M21 33Q26 30 31 33Q26 41 21 33" />
        </g>
      </svg>
      <span>
        Lingo<span>Step</span>
      </span>
    </a>
  );
}
