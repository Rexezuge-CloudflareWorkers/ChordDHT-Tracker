# ChordDHT-Tracker — Background Worker

Scope: `apps/background/**`. Parent index: `../../AGENTS.md`.

`@chord-dht-tracker/background` owns the hourly cron pipeline: `CronTasksWorker` (a kit `CronTasksDurableObject` behind the `CRON_TASKS` binding, cron `0 * * * *`) runs the phased `TaskRegistry`; the tracker's `scheduled()` forwards to the DO (`POST /run`, the single `global` instance serializes runs; the kit's `cronTasksNamespace` hook does the dispatch).

## Package Layout

- `src/CronTasksWorker.ts` — `extends CronTasksDurableObject<Env>` and implements only `createRegistry()`. The kit owns `POST /run` (404/405 otherwise), single-flight with a 15-minute run-age expiry, phases in ascending order with the tasks of a phase settled together (a failure does not stop later phases, and fails the run with a 500 `failed`).
- `src/scheduled/TaskRegistry.ts` — `createTaskRegistry()` returns a fresh kit `TaskRegistry` per run. Phase 1: `StaleNodeCleanupTask`. Phase 2: empty.
- `src/scheduled/StaleNodeCleanupTask.ts` — a kit `AbstractScheduledTask`; resolves `MaintenanceService` through `createRequestScope(env)` and calls `runCleanup(scheduledTime)` (stale vnodes, stale anchors, orphaned vnodes, vnode_count recount). It is not an `AbstractPruningTask` because it is not "delete rows older than N days from one table", and the repo records no run history (no `background_task_runs`).
- `src/index.ts` / `src/scheduled/index.ts` — barrels backing the `.`, `./CronTasksWorker`, `./scheduled`, `./scheduled/*` exports.
- `src/env.d.ts` — `type Env = CloudflareEnv` so the DO typechecks standalone.

## How To Add A Task

1. Create `src/scheduled/<Name>Task.ts` extending the kit's `AbstractScheduledTask<Env>`; implement `handleScheduledTask(event, env, ctx)`.
2. Resolve services via `createRequestScope(env)` + `Tokens.*`.
3. Register it with `.register(phase, new <Name>Task())` in `createTaskRegistry()`.
4. Keep tasks idempotent and phase-appropriate.

## Binding Compat

Wrangler still registers class_name `StaleCleanupWorker` (`apps/api/wrangler.template.jsonc` DO section + migrations unchanged): `apps/api/src/workers/StaleCleanupWorker.ts` is a thin `extends CronTasksWorker` subclass preserving the name, and `apps/api/src/index.ts` re-exports both. Renaming the class needs a Durable Object rename migration.

Logging is the kit's redacted logger; never log node secrets or tokens.
