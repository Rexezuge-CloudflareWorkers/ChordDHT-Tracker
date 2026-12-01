import { createLogger, AbstractScheduledTask } from '@rexezuge/runtime';
import type { ExecutionContextLike, ScheduledControllerLike, TaskRunSummary } from '@rexezuge/runtime';
import { createRequestScope, Tokens } from '@chord-dht-tracker/backend-services/composition';
import type { RequestScopeEnv } from '@chord-dht-tracker/backend-services/composition';

/**
Hourly stale-node cleanup, resolved through the service composition root.

This is a kit `AbstractScheduledTask` and not an `AbstractPruningTask`: the job is
not "delete rows older than N days from one table". It deletes stale vnodes,
then stale anchors, then the vnodes orphaned by the anchor deletion (D1 enforces
no foreign keys) and recounts `vnode_count` on the survivors. Over-limit
eviction stays at registration time (`NodeRegistration`).

The repo records no run history, so there is no run recorder (no
`background_task_runs` table, hence no `BackgroundTaskRunDAO`).
*/
class StaleNodeCleanupTask extends AbstractScheduledTask<Env> {
  protected override async handleScheduledTask(
    event: ScheduledControllerLike,
    env: Env,
    _ctx: ExecutionContextLike,
  ): Promise<TaskRunSummary> {
    const scope = createRequestScope(env as unknown as RequestScopeEnv);
    const summary = await scope.get(Tokens.MaintenanceService).runCleanup(event.scheduledTime);
    createLogger('StaleNodeCleanupTask', 'chord-dht-tracker', env).info(
      `deleted ${summary.deletedAnchors.toString()} anchors, ${summary.deletedVnodes.toString()} vnodes, ${summary.orphanVnodes.toString()} orphans`,
    );
    return {
      itemsProcessed: summary.deletedAnchors + summary.deletedVnodes + summary.orphanVnodes,
      itemsFailed: 0,
      summary: `deleted ${summary.deletedAnchors} anchors, ${summary.deletedVnodes} vnodes, ${summary.orphanVnodes} orphans`,
    };
  }
}

export { StaleNodeCleanupTask };
