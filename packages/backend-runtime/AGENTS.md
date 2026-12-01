# ChordDHT-Tracker — Backend Runtime (Config)

Scope: `packages/backend-runtime/**`. Parent index: `../../AGENTS.md`.

`config/` holds `ConfigurationDefaults.ts` (defaults), `AppConfiguration` (extends the kit's `AppConfiguration`; one method per setting, read through the kit's `EnvParser`) and `ServiceEnv`. The DI container, env parser and worker bases are `@rexezuge/runtime`'s (`Container`, `Token`, `AbstractEntrypointWorker`, `CronTasksDurableObject`). Depends only on `@chord-dht-tracker/shared` and the kit. Add new env vars in `ConfigurationDefaults.ts` (+ an `AppConfiguration` method), not inline.
