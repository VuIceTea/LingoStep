import { useState } from 'react';
import { PiGearSixLight, PiSignOutLight } from 'react-icons/pi';
import { LogoutDialog } from '../logout-dialog';
import { Icon } from './icons';
import { useHeaderMenu } from './use-header-menu';
export function AccountMenu({
  name,
  role,
  initials,
}: {
  name: string;
  role: string;
  initials: string;
}) {
  const { root, trigger, open, toggle } = useHeaderMenu(),
    [logout, ask] = useState(false);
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
            <PiGearSixLight />
            Cài đặt tài khoản
          </a>
          <button
            onClick={() => {
              toggle(false);
              ask(true);
            }}
          >
            <PiSignOutLight />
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
