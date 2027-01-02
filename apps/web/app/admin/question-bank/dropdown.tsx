import { positionMenu } from '../menu-position';
import { useState, useId, useRef } from 'react';
import { Icon } from '../icons';
import { levels } from './client';
export function Badge({ value }: { value: string }) {
  const n = Object.keys(levels).indexOf(value) + 1;
  return (
    <span className={'tag51 ' + value}>
      <span className="bars51">
        {[1, 2, 3].map((x) => (
          <i key={x} style={{ height: x * 4 + 1, opacity: x <= n ? 1 : 0.2 }} />
        ))}
      </span>
      {levels[value]}
    </span>
  );
}
export function Dropdown({
  value,
  options,
  change,
  label,
  placeholder,
  icon,
  level = false,
}: {
  value: string;
  options: Record<string, string>;
  change: (x: string) => void;
  label: string;
  placeholder?: string;
  icon: 'cap' | 'book' | 'rise' | 'filter';
  level?: boolean;
}) {
  const id = useId(),
    ref = useRef<HTMLButtonElement>(null);
  const [open, toggle] = useState(false),
    [up, flip] = useState(false);
  const entries = Object.entries(
    placeholder ? { '': placeholder, ...options } : options,
  );
  const display = (v: string) =>
    level && v ? (
      <Badge value={v} />
    ) : (
      options[v] || placeholder || 'Chọn ' + label.toLowerCase()
    );
  function expand() {
    const r = ref.current!.getBoundingClientRect();
    flip(r.bottom + 235 > innerHeight && r.top > 235);
    toggle(true);
    requestAnimationFrame(() =>
      document
        .getElementById(id)
        ?.querySelector<HTMLButtonElement>('[aria-selected=true]')
        ?.focus({ preventScroll: true }),
    );
  }
  return (
    <div
      className="drop51"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) toggle(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.preventDefault();
          e.stopPropagation();
          toggle(false);
          ref.current?.focus();
        }
        if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
          e.preventDefault();
          if (!open) {
            expand();
            return;
          }
          const buttons = [
            ...e.currentTarget.querySelectorAll<HTMLButtonElement>(
              '[role=option]',
            ),
          ];
          if (!buttons.length) return;
          const idx = buttons.indexOf(
            document.activeElement as HTMLButtonElement,
          );
          buttons[
            e.key === 'Home'
              ? 0
              : e.key === 'End'
                ? buttons.length - 1
                : (idx + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) %
                  buttons.length
          ].focus();
        }
      }}
    >
      <button
        type="button"
        ref={ref}
        aria-haspopup="listbox"
        aria-label={label + ': ' + (options[value] || placeholder || '')}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        className="trigger51"
        onClick={() => (open ? toggle(false) : expand())}
      >
        <Icon n={icon} />
        {display(value)}
        <Icon n="down" />
      </button>
      {open && (
        <div
          ref={positionMenu} role="listbox"
          aria-label={label}
          id={id}
          className={up ? 'above51' : ''}
        >
          {entries.map(([key]) => (
            <button
              key={key}
              type="button"
              role="option"
              aria-selected={key === value}
              onClick={() => {
                change(key);
                toggle(false);
                ref.current?.focus();
              }}
            >
              {display(key)}
              {key === value && <Icon n="check" />}
            </button>
          ))}
          {!entries.length && <small>Chưa có kỳ thi hoạt động</small>}
        </div>
      )}
    </div>
  );
}
