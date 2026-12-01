import { CronTasksDurableObject } from '@rexezuge/runtime';
import type { TaskRegistry } from '@rexezuge/runtime';
import { createTaskRegistry } from './scheduled/TaskRegistry';

/**
The hourly cron Durable Object (`CRON_TASKS`, instance `global`).

Single-flight, the `already_running` answer, the 15-minute run-age expiry (a
wedged run is abandoned so the cron cannot stall forever), phases in ascending
order with the tasks of a phase settled together, and the `POST /run` envelope
are the kit's `CronTasksDurableObject`. This class only names the registry.
*/
class CronTasksWorker extends CronTasksDurableObject<Env> {
  protected createRegistry(): TaskRegistry {
    return createTaskRegistry();
  }
}

export { CronTasksWorker };
