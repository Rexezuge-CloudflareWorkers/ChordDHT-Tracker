import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The `already_running` guard and its expiry.
 *
 * The scheduled-task registry is mocked down to one task whose promise the test
 * controls, so "a run that never settles" is literal: the first run's task
 * returns a promise nothing resolves. The clock is faked (Date only) so a run's
 * age is set, not waited for.
 */
const { handle } = vi.hoisted(() => ({ handle: vi.fn() }));

vi.mock('../../apps/background/src/scheduled/TaskRegistry', async () => {
  const { TaskRegistry } = await import('@rexezuge/runtime');
  return {
    // Phase 1 carries the one controlled task; phase 2 is empty.
    createTaskRegistry: (): InstanceType<typeof TaskRegistry> =>
      new TaskRegistry().register(1, { handle } as unknown as Parameters<InstanceType<typeof TaskRegistry>['register']>[1]),
  };
});

import { DEFAULT_MAX_RUN_AGE_MS as MAX_RUN_AGE_MS } from '@rexezuge/runtime';
import { CronTasksWorker } from '@chord-dht-tracker/background/CronTasksWorker';

const START = 1_778_200_000_000;

function createWorker(): CronTasksWorker {
  return new CronTasksWorker({ waitUntil: vi.fn() } as unknown as DurableObjectState, {} as Env);
}

function runRequest(): Request {
  return new Request('https://cron-tasks.invalid/run', {
    method: 'POST',
    body: JSON.stringify({ cron: '0 * * * *', scheduledTime: START }),
  });
}

/**
Starts a run whose task never settles, and lets it reach the task.
*/
async function startWedgedRun(worker: CronTasksWorker): Promise<void> {
  handle.mockReturnValueOnce(new Promise<void>(() => {}));
  void worker.fetch(runRequest());
  await vi.waitFor(() => expect(handle).toHaveBeenCalledOnce());
}

describe('CronTasksWorker run guard', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(START);
    handle.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('completes a run and releases the guard', async () => {
    const worker = createWorker();
    const first: Response = await worker.fetch(runRequest());
    const second: Response = await worker.fetch(runRequest());

    await expect(first.json()).resolves.toEqual({ status: 'completed' });
    await expect(second.json()).resolves.toEqual({ status: 'completed' });
    expect(handle).toHaveBeenCalledTimes(2);
  });

  it('answers already_running while a run younger than the maximum age is in flight', async () => {
    const worker = createWorker();
    await startWedgedRun(worker);

    vi.setSystemTime(START + MAX_RUN_AGE_MS - 1);
    const response: Response = await worker.fetch(runRequest());

    expect(response.status).toBe(202);
    await expect(response.json()).resolves.toEqual({ status: 'already_running' });
    expect(handle).toHaveBeenCalledOnce();
  });

  it('expires a wedged run older than the maximum age and starts a new one', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const worker = createWorker();
    await startWedgedRun(worker);

    vi.setSystemTime(START + MAX_RUN_AGE_MS);
    const response: Response = await worker.fetch(runRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ status: 'completed' });
    expect(handle).toHaveBeenCalledTimes(2);
    expect(
      warn.mock.calls
        .flat()
        .filter((arg) => typeof arg === 'string')
        .join(' '),
    ).toContain('Expiring a cron run');

    // The replacement released the guard on settle; the wedged run, which still
    // has not settled, does not hold it either.
    const next: Response = await worker.fetch(runRequest());
    await expect(next.json()).resolves.toEqual({ status: 'completed' });
  });
});
