import { AbstractDurableObjectWorker } from '@chord-dht-tracker/backend-runtime/base';
import { tasksForPhase } from './scheduled/TaskRegistry';

const RUN_PATH = '/run';

/**
How long an in-flight run may hold the `already_running` guard.

The guard is in-memory, so a task whose upstream call never settles would make
every later tick answer 202 until the Durable Object is evicted, and the cron
would silently stop. A run older than this is treated as wedged: it is logged
and a new run is allowed. Fifteen minutes, the same value and semantics as
AWS-AccessBridge's `CronTasksWorker`, pending the kit's cron Durable Object.
Against this repo's hourly cron it is shorter than one tick, so the next
scheduled run after a wedged one always starts fresh.
*/
const MAX_RUN_AGE_MS = 15 * 60 * 1000;

interface ActiveRun {
  promise: Promise<void>;
  startedAt: number;
}

interface RunRequest {
  cron?: unknown;
  scheduledTime?: unknown;
}

// Durable Object serializing the hourly cron: the tracker's `scheduled()`
// forwards to the `CRON_TASKS` DO stub (`POST /run`), and the single instance
// (`idFromName('global')`) guarantees only one run at a time — a concurrent
// `POST /run` gets `already_running` → 202 (unless the active run is older
// than `MAX_RUN_AGE_MS`). Runs `tasksForPhase(1)` in parallel, then
// `tasksForPhase(2)` in parallel.
class CronTasksWorker extends AbstractDurableObjectWorker {
  private currentRun: ActiveRun | undefined;

  protected override async onRequest(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== RUN_PATH) {
      return Response.json({ error: 'Not Found' }, { status: 404 });
    }
    if (request.method !== 'POST') {
      return Response.json({ error: 'Method Not Allowed' }, { status: 405, headers: { Allow: 'POST' } });
    }
    if (this.currentRun) {
      const ageMs = Date.now() - this.currentRun.startedAt;
      if (ageMs < MAX_RUN_AGE_MS) {
        return Response.json({ status: 'already_running' }, { status: 202 });
      }
      // The old promise is abandoned, not cancelled: nothing can cancel a hung
      // await. Its `finally` below compares identity, so when (if) it settles it
      // cannot clear the guard of the run that replaced it.
      console.warn('Expiring a cron run that outlived the maximum age; starting a new one:', { ageMs, maxAgeMs: MAX_RUN_AGE_MS });
      this.currentRun = undefined;
    }

    const run: ActiveRun = { promise: this.runScheduledTaskRequest(request), startedAt: Date.now() };
    this.currentRun = run;
    try {
      await run.promise;
      return Response.json({ status: 'completed' });
    } catch {
      console.error('CronTasksWorker run failed');
      return Response.json({ status: 'failed' }, { status: 500 });
    } finally {
      if (this.currentRun === run) {
        this.currentRun = undefined;
      }
    }
  }

  private async runScheduledTaskRequest(request: Request): Promise<void> {
    const event = await this.createScheduledController(request);
    const ctx = this.createExecutionContext();
    await Promise.all(tasksForPhase(1).map((task) => task.handle(event, this.env, ctx)));
    await Promise.all(tasksForPhase(2).map((task) => task.handle(event, this.env, ctx)));
  }

  private async createScheduledController(request: Request): Promise<ScheduledController> {
    let payload: RunRequest = {};
    try {
      payload = (await request.json());
    } catch {
      payload = {};
    }
    return {
      cron: typeof payload.cron === 'string' ? payload.cron : '',
      scheduledTime: typeof payload.scheduledTime === 'number' ? payload.scheduledTime : Date.now(),
      noRetry: (): void => undefined,
    };
  }
}

export { CronTasksWorker, MAX_RUN_AGE_MS };
