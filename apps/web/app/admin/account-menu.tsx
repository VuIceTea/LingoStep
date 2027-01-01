import { useState, useRef, useEffect } from 'react';
import { LuSettings, LuLogOut } from 'react-icons/lu';
import { LogoutDialog } from '../logout-dialog';
import { Icon } from './icons';
export function AccountMenu({
  name,
  role,
  initials,
}: {
  name: string;
  role: string;
  initials: string;
}) {
  const [open, toggle] = useState(false),
    [logout, ask] = useState(false);
  const root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(e: Event) {
      if (!root.current?.contains(e.target as Node)) toggle(false);
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        toggle(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  return (
    <div ref={root} className="account14">
      <button
        ref={trigger}
        className="user"
        aria-expanded={open}
        aria-controls={open ? 'account-links' : undefined}
        onClick={() => toggle(!open)}
      >
        <span className="avatar">{initials}</span>
        <div>
          {name}
          <small>{role}</small>
        </div>
        <Icon n="down" />
      </button>
      {open && (
        <div id="account-links">
          <a href="/settings">
            <LuSettings />
            Cài đặt tài khoản
          </a>
          <button
            onClick={() => {
              toggle(false);
              ask(true);
            }}
          >
            <LuLogOut />
            Đăng xuất
          </button>
        </div>
      )}
      {logout && (
        <LogoutDialog
          redirect="/login"
          close={() => {
            ask(false);
            trigger.current?.focus();
          }}
        />
      )}
    </div>
  );
}
