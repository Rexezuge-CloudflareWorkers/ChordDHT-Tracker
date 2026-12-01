import { AppConfiguration as KitAppConfiguration, EnvParser } from '@rexezuge/runtime';
import {
  DEFAULT_MAX_NODES,
  DEFAULT_MAX_VNODES_PER_ANCHOR,
  DEFAULT_MIN_ANCHOR_RATIO,
  DEFAULT_SERVE_SPA_FROM_WORKER,
  DEFAULT_STABLE_BASE_MEMBERS,
  DEFAULT_STABLE_BASE_MIN_SIZE,
  DEFAULT_STALE_CLEANUP_AFTER_HOURS,
  DEFAULT_STALE_THRESHOLD_SECONDS,
} from './ConfigurationDefaults';

/**
Typed view over the tracker's environment configuration, built on the kit's
`AppConfiguration`. Each method reads the env captured at construction through
the kit's `EnvParser`, so env parsing is stubbable by passing a plain object.
*/
class AppConfiguration extends KitAppConfiguration {
  constructor(env: unknown) {
    super(env);
  }

  // ─── Tracker ring ───
  public getMaxNodes(): number {
    return EnvParser.positiveInt(this.raw(), 'MAX_NODES', DEFAULT_MAX_NODES);
  }

  public getStaleThresholdSeconds(): number {
    return EnvParser.positiveInt(this.raw(), 'STALE_THRESHOLD_SECONDS', DEFAULT_STALE_THRESHOLD_SECONDS);
  }

  public getCleanupAfterHours(): number {
    return EnvParser.positiveInt(this.raw(), 'STALE_CLEANUP_AFTER_HOURS', DEFAULT_STALE_CLEANUP_AFTER_HOURS);
  }

  // ─── vNode policy ───
  public getMaxVNodesPerAnchor(): number {
    return EnvParser.positiveInt(this.raw(), 'MAX_VNODES_PER_ANCHOR', DEFAULT_MAX_VNODES_PER_ANCHOR);
  }

  public getMinAnchorRatio(): number {
    const raw = EnvParser.string(this.raw(), 'MIN_ANCHOR_RATIO', DEFAULT_MIN_ANCHOR_RATIO);
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1 ? parsed : Number(DEFAULT_MIN_ANCHOR_RATIO);
  }

  // ─── Stable base ───
  public getStableBaseMembers(): string {
    return EnvParser.string(this.raw(), 'STABLE_BASE_MEMBERS', DEFAULT_STABLE_BASE_MEMBERS);
  }

  public getStableBaseMembersList(): string[] {
    return this.getStableBaseMembers()
      .split(',')
      .map((member: string): string => member.trim())
      .filter((member: string): boolean => member.length > 0);
  }

  public getStableBaseMinSize(): number {
    return EnvParser.positiveInt(this.raw(), 'STABLE_BASE_MIN_SIZE', DEFAULT_STABLE_BASE_MIN_SIZE);
  }

  // ─── Misc ───
  public isServeSpaFromWorker(): boolean {
    return EnvParser.boolean(this.raw(), 'SERVE_SPA_FROM_WORKER', DEFAULT_SERVE_SPA_FROM_WORKER);
  }
}

export { AppConfiguration };
