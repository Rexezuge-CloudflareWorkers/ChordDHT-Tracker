import { TaskRegistry } from '@rexezuge/runtime';
import { StaleNodeCleanupTask } from './StaleNodeCleanupTask';

/**
Phase 1 runs fully before phase 2 starts; tasks within a phase settle together.
Add new cron tasks here, never in the worker. A fresh registry per run.
*/
function createTaskRegistry(): TaskRegistry {
  return new TaskRegistry().register(1, new StaleNodeCleanupTask());
}

export { createTaskRegistry };
