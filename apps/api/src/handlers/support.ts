import type { TrackerNode } from '@chord-dht-tracker/contracts';
import type { PublicTrackerNodeRecord, TrackerNodeRecord } from '@chord-dht-tracker/shared';
import { createRequestScope } from '@chord-dht-tracker/backend-services/composition';
import type { RequestScopeEnv } from '@chord-dht-tracker/backend-services/composition';

/**
The per-request service scope for a handler. The Worker's `Env` carries every binding the scope needs.
*/
function scopeFor(env: Env): ReturnType<typeof createRequestScope> {
  return createRequestScope(env as unknown as RequestScopeEnv);
}

/**
A clamped integer from a validated query string. A missing or non-integer value falls back, an out-of-range one is
clamped (the query schema bounds the string, not the number).
*/
function intParam(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (raw === undefined) return fallback;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) ? Math.max(min, Math.min(max, parsed)) : fallback;
}

/**
The wire shape of a node record. The services type the JSON columns (`successor_list`, `rtt_samples`, ...) as
"string or parsed" because the DAO row carries the stored text; every node the services return has been through
`parseNodeJsonColumns`, so on the wire they are always parsed (or `null`).
*/
type WireNode = TrackerNode;

function asWireNode(node: TrackerNodeRecord | PublicTrackerNodeRecord): WireNode {
  return node as unknown as WireNode;
}

export { asWireNode, intParam, scopeFor };
export type { WireNode };
