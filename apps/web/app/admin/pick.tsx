import { useRef, useState, useEffect, type ReactNode } from 'react';
import { PiCheckLight, PiCaretDownLight, PiBookOpenLight } from 'react-icons/pi';
import { positionMenu } from './menu-position';
export function Pick({
  items,
  value,
  choose,
  course = false,
  children,
  title,
  className,
}: {
  items: string[];
  value: number;
  choose: (i: number) => void;
  course?: boolean;
  children?: ReactNode;
  title: string;
  className?: string;
}) {
  const [open, toggle] = useState(false),
    root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(e: Event) {
      if (!root.current?.contains(e.target as Node)) toggle(false);
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [open]);
  return (
    <div
      className={'pick46 ' + (course ? 'courses46' : '')}
      ref={root}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          toggle(false);
          root.current?.querySelector('button')?.focus();
        }
      }}
    >
      <button
        type="button"
        aria-label={title + ' · ' + (items[value] ?? '')}
        className={className ?? (course ? 'bt40' : 'mint40')}
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        {course && <PiBookOpenLight />}
        {children ?? items[value]}
        <PiCaretDownLight />
      </button>
      {open && (
        <div ref={positionMenu}>
          {items.map((v, i) => (
            <button
              type="button"
              key={i}
              aria-pressed={i === value}
              className={i === value ? 'selected' : ''}
              onClick={() => {
                choose(i);
                toggle(false);
                root.current?.querySelector('button')?.focus();
              }}
            >
              {v}
              {i === value && <PiCheckLight />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
