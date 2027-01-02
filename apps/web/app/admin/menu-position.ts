// Keep the panel inside its React parent for blur, keyboard and dialog handling.
// A manual popover lifts it above scrolling tables without a portal.
export function positionMenu(panel: HTMLDivElement | null) {
  if (!panel) return;
  const trigger = panel.previousElementSibling;
  if (!(trigger instanceof HTMLElement)) return;
  const owner = panel.parentElement!;
  const details = owner instanceof HTMLDetailsElement ? owner : null;
  panel.classList.add('admin-options');
  function place() {
    if (!panel || !(trigger instanceof HTMLElement)) return;
    if (details && !details.open) {
      if (
        typeof panel.showPopover === 'function' &&
        panel.matches(':popover-open')
      )
        panel.hidePopover();
      return;
    }
    if (panel.showPopover && !panel.matches(':popover-open'))
      panel.showPopover();
    const r = trigger.getBoundingClientRect();
    const viewport = window.visualViewport;
    const top = viewport?.offsetTop ?? 0,
      left = viewport?.offsetLeft ?? 0;
    const width = Math.min(
      document.documentElement.clientWidth,
      viewport?.width ?? innerWidth,
    );
    const height = viewport?.height ?? innerHeight;
    const gap = 8;
    const below = height + top - r.bottom - 2 * gap,
      above = r.top - top - 2 * gap;
    const w = Math.min(
      width - 2 * gap,
      Math.max(r.width, owner.classList.contains('courses46') ? 340 : 210),
    );
    panel.style.width = w + 'px';
    const up = below < Math.min(300, panel.scrollHeight) && above > below;
    panel.style.maxHeight =
      Math.max(0, Math.min(300, up ? above : below)) + 'px';
    panel.style.left =
      Math.max(left + gap, Math.min(r.left, left + width - w - gap)) + 'px';
    panel.style.top =
      (up ? r.top - gap - panel.offsetHeight : r.bottom + gap) + 'px';
  }
  if (typeof panel.showPopover === 'function') panel.popover = 'manual';
  const controller = new AbortController(),
    signal = controller.signal;
  const sync = () => {
    place();
    const active = panel.querySelector<HTMLElement>(
      '.on,.selected,.picked,[aria-selected=true]',
    );
    if (active)
      panel.scrollTop = Math.max(0, active.offsetTop - panel.clientHeight / 2);
  };
  sync();
  details?.addEventListener('toggle', sync, { signal });
  window.addEventListener('resize', place, { signal });
  window.visualViewport?.addEventListener('resize', place, { signal });
  window.addEventListener(
    'scroll',
    (e) => {
      if (e.target !== panel) place();
    },
    { capture: true, signal },
  );
  owner.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        trigger.focus();
        return;
      }
      if (
        owner.classList.contains('drop51') ||
        !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key) ||
        (details && !details.open)
      )
        return;
      const items = Array.from(
        panel.querySelectorAll('button:not(:disabled)'),
      ) as HTMLButtonElement[];
      if (!items.length) return;
      e.preventDefault();
      const i = items.indexOf(document.activeElement as HTMLButtonElement);
      items[
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? items.length - 1
            : e.key === 'ArrowDown'
              ? (i + 1) % items.length
              : i <= 0
                ? items.length - 1
                : i - 1
      ].focus();
    },
    { signal },
  );
  return () => controller.abort();
}
