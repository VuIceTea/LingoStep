import { useState, useEffect } from 'react';
import { Tools } from '../student/tools';
import type { Account } from '../student/client';
import type { OpenPanel } from './catalog';
export function Header({
  open,
  user,
  settings = false,
  catalog = false,
  exams = false,
  flashcards = false,
  dictionary = false,
}: {
  open: OpenPanel;
  user: Account | null;
  settings?: boolean;
  catalog?: boolean;
  exams?: boolean;
  flashcards?: boolean;
  dictionary?: boolean;
}) {
  async function logout() {
    try {
      const r = await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      if (r.ok) {
        location.replace('/');
        return;
      }
    } catch {}
    window.alert('Chưa đăng xuất được. Vui lòng thử lại.');
  }
  const [menu, setMenu] = useState(false),
    [active, setActive] = useState(
      dictionary
        ? 'dictionary'
        : flashcards
          ? 'flash'
          : exams
            ? 'tests'
            : catalog
              ? 'courses'
              : settings
                ? ''
                : 'top',
    );
  useEffect(() => {
    function track() {
      if (dictionary) {
        setActive('dictionary');
        return;
      }
      if (flashcards) {
        setActive('flash');
        return;
      }
      if (exams) {
        setActive('tests');
        return;
      }
      if (catalog) {
        setActive('courses');
        return;
      }
      if (settings) {
        setActive('');
        return;
      }
      setActive(
        ['tests', 'courses'].find(
          (id) =>
            (document.getElementById(id)?.getBoundingClientRect().top ??
              Infinity) < 160,
        ) ?? 'top',
      );
    }
    track();
    window.addEventListener('scroll', track);
    return () => window.removeEventListener('scroll', track);
  }, [settings, catalog, exams, flashcards, dictionary]);
  return (
    <header>
      <div className="wrap">
        <a className="logo" href="/#top">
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
        <nav className={menu ? 'open' : ''} onClick={() => setMenu(false)}>
          <a
            className={active === 'top' ? 'active' : ''}
            aria-current={active === 'top' ? 'location' : undefined}
            href="/#top"
          >
            Trang chủ
          </a>
          <a
            className={active === 'courses' ? 'active' : ''}
            aria-current={active === 'courses' ? 'location' : undefined}
            href="/courses"
          >
            Khóa học
          </a>
          <a
            className={active === 'tests' ? 'active' : ''}
            aria-current={active === 'tests' ? 'page' : undefined}
            href="/tests"
          >
            Luyện thi
          </a>
          <a
            href="/flashcards"
            className={active === 'flash' ? 'active' : ''}
            aria-current={active === 'flash' ? 'page' : undefined}
          >
            Flashcard
          </a>
          <a
            href="/dictionary"
            className={active === 'dictionary' ? 'active' : ''}
            aria-current={active === 'dictionary' ? 'page' : undefined}
          >
            Tra cứu
          </a>
          {settings || user?.roles.includes('student') ? null : user ? (
            <>
            {user.roles.includes('admin')&&<a className="mobile-login" href="/admin">Quản trị</a>}
            <button className="mobile-login" onClick={logout}>
              Đăng xuất
            </button></>
          ) : (
            <button className="mobile-login" onClick={() => open('login')}>
              Đăng nhập
            </button>
          )}
        </nav>
        <div className="actions">
          {(settings || user?.roles.includes('student')) && (
            <Tools account={user!} open={open} logout={logout} />
          )}
          {settings || user?.roles.includes('student') ? null : user ? (
            <>
              {user.roles.includes("admin")&&<a href="/admin">Quản trị</a>}
              <span className="user-name">{user.displayName}</span>
              <button className="cta" onClick={logout}>
                Đăng xuất
              </button>
            </>
          ) : (
            <>
              <button onClick={() => open('login')}>Đăng nhập</button>
              <button className="cta" onClick={() => open('register')}>
                Đăng ký
              </button>
            </>
          )}
          <button
            className="menu"
            aria-label="Mở menu"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            ☰
          </button>
        </div>
      </div>
    </header>
  );
}
