import { z } from 'zod';

/**
The response shapes of the tracker API, shared by the Worker (which documents them at `/docs`) and the
dashboard (which types its calls from them). A guest sees every field of a node masked to `null` except
`node_id`, so every field is nullable.
*/
const nullableString = z.string().nullable();
const nullableNumber = z.number().nullable();

const VNodeEntryResponseSchema = z.object({
  vnode_id: z.string(),
  index: z.number(),
  status: z.string().optional(),
});

const TrackerNodeSchema = z.object({
  node_id: z.string(),
  is_vnode: z.boolean().optional(),
  anchor_id: nullableString.optional(),
  vnode_index: nullableNumber.optional(),
  uri: nullableString,
  status: nullableString,
  joined_at: nullableString,
  last_seen: nullableString,
  report_count: nullableNumber,
  successor_id: nullableString,
  predecessor_id: nullableString,
  successor_list_size: nullableNumber,
  successor_list_capacity: nullableNumber,
  finger_table_coverage: nullableNumber,
  uptime_seconds: nullableNumber,
  maintenance_cycles: nullableNumber,
  cert_json: nullableString,
  cert_expires_at: nullableNumber,
  region: nullableString,
  maintenance_mode: nullableString,
  cache_hits: nullableNumber,
  cache_misses: nullableNumber,
  cache_size: nullableNumber,
  predecessor_list_size: nullableNumber,
  successor_list: z.array(z.string()).nullable(),
  predecessor_list: z.array(z.string()).nullable(),
  rtt_samples: z.record(z.string(), z.number()).nullable(),
  finger_nodes: z.array(z.string()).nullable(),
  vnode_count: nullableNumber,
  vnodes: z.array(VNodeEntryResponseSchema).optional(),
});

const NodesResponseSchema = z.object({
  nodes: z.array(TrackerNodeSchema),
  total: z.number(),
  limit: z.number(),
  offset: z.number(),
});

const StatsSummarySchema = z.object({
  total_nodes: z.number(),
  active_nodes: z.number(),
  isolated_nodes: z.number(),
  leaving_nodes: z.number(),
  stale_nodes: z.number(),
  avg_finger_table_coverage: nullableNumber,
  avg_uptime_seconds: nullableNumber,
  oldest_node_joined_at: nullableString,
  newest_node_joined_at: nullableString,
  expiring_cert_nodes: z.number(),
  active_maintenance_nodes: z.number(),
  avg_cache_hit_rate: nullableNumber,
});

const StatsResponseSchema = z.object({
  anchor_nodes: StatsSummarySchema,
  vnodes: StatsSummarySchema,
  tracker_uptime_seconds: z.number(),
  stale_threshold_seconds: z.number(),
  stats_generated_at: z.string(),
});

const RegionsResponseSchema = z.object({ regions: z.record(z.string(), z.number()) });

const HealthResponseSchema = z.object({ status: z.string(), uptime_seconds: z.number(), timestamp: z.string() });

const PolicyResponseSchema = z.object({ max_vnodes_per_anchor: z.number(), min_anchor_ratio: z.number() });

const GeoResponseSchema = z.object({ region: nullableString, country: nullableString });

const StableBaseResponseSchema = z.object({
  stable_base_min_size: z.number(),
  configured_count: z.number(),
  live_count: z.number(),
  degraded: z.boolean(),
  emergency: z.boolean(),
  emergency_threshold: z.number(),
  stale_threshold_seconds: z.number(),
  checked_at: z.string(),
  members: z.array(
    z.object({
      node_id: z.string(),
      uri: z.string(),
      registered: z.boolean(),
      status: nullableString,
      last_seen: nullableString,
      live: z.boolean(),
    }),
  ),
});

const SeedsResponseSchema = z.object({
  // Each seed is `{ node_id, uri }`, plus `certificate` (include_cert) and the vnode fields when known.
  seeds: z.array(
    z.object({
      node_id: z.string(),
      uri: z.string(),
      certificate: z.unknown().optional(),
      anchor_id: z.string().optional(),
      vnode_proof: z.unknown().optional(),
    }),
  ),
  total_known: z.number(),
  note: z.string(),
});

const RegisterResponseSchema = z.object({
  registered: z.boolean(),
  region: nullableString,
  known_nodes_count: z.number(),
  message: z.string(),
});

const DeleteResponseSchema = z.object({ deregistered: z.boolean(), node_id: z.string() });

const CrlSchema = z.object({
  version: z.number(),
  updated_at: z.number(),
  revoked_node_ids: z.array(z.string()),
  signature: z.string(),
});

const HeartbeatResponseSchema = z.object({
  acknowledged: z.boolean(),
  tracker_time: z.string(),
  vnodes: z
    .object({ updated: z.number(), errors: z.array(z.object({ vnode_id: z.string(), code: z.string() })) })
    .optional(),
  crl_version: z.number().optional(),
  crl: CrlSchema.optional(),
});

const CrlUploadResponseSchema = z.object({ updated: z.boolean(), version: z.number(), revoked_count: z.number() });

const AdminVerifyResponseSchema = z.object({ admin: z.boolean() });

type TrackerNode = z.output<typeof TrackerNodeSchema>;
type NodesResponse = z.output<typeof NodesResponseSchema>;
type RegionsResponse = z.output<typeof RegionsResponseSchema>;
type StatsResponse = z.output<typeof StatsResponseSchema>;
type StatsSummary = z.output<typeof StatsSummarySchema>;

export {
  AdminVerifyResponseSchema,
  CrlSchema,
  CrlUploadResponseSchema,
  DeleteResponseSchema,
  GeoResponseSchema,
  HealthResponseSchema,
  HeartbeatResponseSchema,
  NodesResponseSchema,
  PolicyResponseSchema,
  RegionsResponseSchema,
  RegisterResponseSchema,
  SeedsResponseSchema,
  StableBaseResponseSchema,
  StatsResponseSchema,
  StatsSummarySchema,
  TrackerNodeSchema,
  VNodeEntryResponseSchema,
};
export type { NodesResponse, RegionsResponse, StatsResponse, StatsSummary, TrackerNode };
