import { describe, expect, it, vi } from 'vitest';
import { createTaskRegistry } from '@chord-dht-tracker/background/scheduled';
import { StaleNodeCleanupTask } from '@chord-dht-tracker/background/scheduled/StaleNodeCleanupTask';
import { createD1, createStmt } from '../mocks/d1';
import { createEnv } from '../mocks/env';

const NOW_MS = new Date('2026-09-14T12:00:00.000Z').getTime();

function event(): ScheduledController {
  return { cron: '0 * * * *', scheduledTime: NOW_MS, noRetry: () => {} };
}

const ctx = { waitUntil: vi.fn(), passThroughOnException: vi.fn() };

describe('StaleNodeCleanupTask', () => {
  it('cleans through the service scope, reports what it deleted and cuts off at 24h', async () => {
    const db = createD1(createStmt({ changes: 3 }), createStmt({ changes: 2 }), createStmt({ changes: 1 }), createStmt());
    const task = new StaleNodeCleanupTask();

    await expect(task.handle(event(), createEnv(db), ctx)).resolves.toBeUndefined();

    const prepare = db.prepare as unknown as ReturnType<typeof vi.fn>;
    expect(prepare).toHaveBeenCalledTimes(4);
    const vnodeStmt = prepare.mock.results[0].value as unknown as { bind: ReturnType<typeof vi.fn> };
    expect(vnodeStmt.bind).toHaveBeenCalledWith(Math.floor(NOW_MS / 1000) - 24 * 3600);
  });

  it('lets a failing cleanup reject, so the cron run is reported failed rather than swallowed', async () => {
    const db = createD1();
    (db.prepare as unknown as ReturnType<typeof vi.fn>).mockImplementation(() => {
      throw new Error('no such table vnodes');
    });
    const failure = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(new StaleNodeCleanupTask().handle(event(), createEnv(db), ctx)).rejects.toThrow();
    failure.mockRestore();
  });

  it('is registered in phase 1 only', () => {
    const registry = createTaskRegistry();
    expect(registry.tasksForPhase(1)).toHaveLength(1);
    expect(registry.tasksForPhase(1)[0]).toBeInstanceOf(StaleNodeCleanupTask);
    expect(registry.tasksForPhase(2)).toEqual([]);
  });
});
