import { it, expect, vi } from 'vitest';
import { firstValueFrom } from 'rxjs';
import { OperationsController } from './operations.js';
import { period } from './admin-dashboard.service.js';

it('uses Vietnam midnight for current and previous ranges', () => {
  const p = period(7, new Date('2027-01-01T17:01:00Z'));
  expect(p.until.toISOString()).toBe('2027-01-02T17:00:00.000Z');
  expect(+p.from - +p.previous).toBe(7 * 86400000);
});
it('shares refreshes only for identical periods and sources', async () => {
  const controller = new OperationsController(
    {} as never,
    {} as never,
    {} as never,
  );
  const read = vi
    .spyOn(
      controller as unknown as { read: (q: unknown) => Promise<unknown> },
      'read',
    )
    .mockImplementation(async (q) => q);
  const q = { days: '30', source: 'real' } as const;
  expect((await firstValueFrom(controller.live(q))).data).toEqual(q);
  await controller.snapshot(q);
  expect(read).toHaveBeenCalledTimes(1);
  await controller.snapshot({ ...q, source: 'sandbox' });
  await controller.snapshot({ ...q, days: '90' });
  expect(read).toHaveBeenCalledTimes(3);
});

it('isolates audit visibility, coalesces slow reads and retries failed refreshes', async () => {
  const controller = new OperationsController(
    {} as never,
    {} as never,
    {} as never,
  );
  const read = vi
    .spyOn(
      controller as unknown as {
        read: (q: unknown, audit: boolean) => Promise<boolean>;
      },
      'read',
    )
    .mockRejectedValueOnce(new Error('unavailable'))
    .mockImplementation(async (_, audit) => audit);
  const q = { days: '7', source: 'real' } as const;
  await expect(controller.snapshot(q)).rejects.toThrow('unavailable');
  const pending = controller.snapshot(q);
  expect(controller.snapshot(q)).toBe(pending);
  expect(await pending).toBe(false);
  expect(
    await controller.snapshot(q, { dashboardGrants: ['audit'] } as never),
  ).toBe(true);
  expect(read).toHaveBeenCalledTimes(3);
});
