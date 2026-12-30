import type { DragEvent, KeyboardEvent, PointerEvent } from 'react';
import { Icon } from '../../icons';
export type Level = 'part' | 'group' | 'question';
export function sortable(
  locked: boolean,
  move: (level: Level, from: number, to: number) => void,
) {
  let source: { level: Level; index: number } | undefined;
  let target: HTMLElement | null = null;
  function highlight(node: HTMLElement | null) {
    target?.classList.remove('drop49');
    target = node;
    target?.classList.add('drop49');
  }
  function clear() {
    source = undefined;
    highlight(null);
  }
  function attributes(level: Level, index: number) {
    if (locked) return {};
    return {
      'data-level': level,
      'data-index': index,
      draggable: true,
      title: 'Kéo để sắp xếp hoặc dùng Alt + phím mũi tên',
      onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
        if (
          !e.altKey ||
          !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)
        )
          return;
        e.preventDefault();
        const to = index + (['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 1);
        move(level, index, to);
        requestAnimationFrame(() =>
          document
            .querySelector<HTMLButtonElement>(
              '[data-level="' + level + '"][data-index="' + to + '"]',
            )
            ?.focus(),
        );
      },
      onDragStart(e: DragEvent<HTMLButtonElement>) {
        source = { level, index };
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(index));
      },
      onDragOver(e: DragEvent<HTMLButtonElement>) {
        if (source?.level === level) {
          e.preventDefault();
          highlight(e.currentTarget);
        }
      },
      onDragLeave(e: DragEvent<HTMLButtonElement>) {
        if (target === e.currentTarget) highlight(null);
      },
      onDragEnd: clear,
      onDrop(e: DragEvent<HTMLButtonElement>) {
        e.preventDefault();
        if (source?.level === level) move(level, source.index, index);
        clear();
      },
    };
  }
  function handle(level: Level, index: number) {
    if (locked) return null;
    function point(e: PointerEvent<HTMLSpanElement>) {
      return (
        document
          .elementFromPoint(e.clientX, e.clientY)
          ?.closest<HTMLElement>('[data-level="' + level + '"]') ?? null
      );
    }
    return (
      <span
        className="grip49"
        aria-hidden
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse') return;
          e.currentTarget.setPointerCapture(e.pointerId);
          source = { level, index };
        }}
        onPointerMove={(e) => {
          if (e.pointerType !== 'mouse' && source) highlight(point(e));
        }}
        onPointerCancel={clear}
        onPointerUp={(e) => {
          if (e.pointerType === 'mouse' || !source) return;
          const node = point(e);
          clear();
          if (node) move(level, index, Number(node.dataset.index));
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <Icon n="drag" />
      </span>
    );
  }
  return { attributes, handle };
}
