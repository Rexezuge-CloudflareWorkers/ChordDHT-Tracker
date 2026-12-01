# Chord DHT Tracker

A Cloudflare Worker that acts as the centralized bootstrap and health-monitoring component for a [Chord DHT](https://pdos.csail.mit.edu/papers/ton:chord/paper-ton.pdf) learning system. Chord nodes are fully peer-to-peer and do not depend on this Tracker for routing — the Tracker only provides seed discovery, global statistics, and optional certificate-based identity verification.

Now at **v5.0** with stable-base monitoring for the Zave-corrected Chord protocol. The Tracker still supports v4.0 virtual nodes (VNodes), validates VNodeProof signatures, exposes `GET /tracker/policy`, and now adds `GET /tracker/stable_base` for configured physical-anchor liveness.

> **Learning system** — designed for studying the Chord protocol. Not intended for production use.

## Sister Project

[**ChordDHT**](https://github.com/Rexezuge-DockerUtils/ChordDHT) — the Go node implementation that joins a Chord ring and uses this Tracker for bootstrapping and heartbeats.

[**ChordDHT-Design**](https://github.com/Rexezuge-Gists/ChordDHT-Design) — design documentation for the ChordDHT system.

## Architecture

```
          ┌──────────────────────────────────────┐
          │         Chord DHT Tracker            │
          │  (this repo — Cloudflare Worker)     │
          │                                      │
          │  POST /tracker/nodes        register  │
          │  GET  /tracker/nodes/seeds   seeds   │
          │  POST /tracker/nodes/:id/heartbeat   │
          │  GET  /tracker/crl       revocation  │
          │  GET  /tracker/stats      dashboard  │
          │  GET  /tracker/health     liveness   │
          │  GET  /tracker/admin/verify  admin   │
          │  GET  /tracker/policy    vnode policy│
          │  GET  /tracker/stable_base stable base│
          └──────────────────────────────────────┘
                    ▲ optional bootstrap only
        ┌───────────┼───────────────────────────┐
        │           │                           │
   ┌────┴────┐ ┌────┴────┐               ┌─────┴────┐
   │ Node A  │ │ Node B  │  · · ·        │ Node N   │
   └─────────┘ └─────────┘               └──────────┘
        └────────────── P2P HTTP ─────────────────┘
          find_successor / rectify / stabilize / …
```

The Tracker stores a registry of known nodes and serves random seed lists for new nodes to bootstrap. Once a node has joined the ring, all routing happens peer-to-peer; the Tracker going offline has zero effect on an established ring.

## Chord Parameters

| Parameter             | Value                           | Notes                                       |
| --------------------- | ------------------------------- | ------------------------------------------- |
| ID space              | `m = 160`                       | SHA-1, matches the original Chord paper     |
| Successor list length | `r = 5` (v3.0+)                 | Tolerates up to 4 consecutive node failures |
| Stable base           | `r + 1` physical anchors (v5.0) | VNodes do not count toward this minimum     |
| Maintenance interval  | 15 s active / 60 s quiet        | Adaptive per topology activity              |
| Max routing hops      | 161 (`m + 1`)                   | Hard limit per `find_successor` iteration   |
| Expected routing cost | O(log N) hops                   | Guaranteed by finger table                  |

**Node ID formula:** `SHA-1` of the node's canonical HTTPS URI (lowercase scheme + host, no trailing slash, non-443 port retained). Example: `SHA-1("https://node1.example.com")` → `a94a8fe5ccb19ba61c4c0873d391e987982fbbd3`.

## Node Lifecycle

```
INITIALIZING → JOINING → ACTIVE ──→ LEAVING → (exit)
                   │         │
                   └────┐    └──→ ISOLATED ──→ JOINING (rejoin)
                        │
                 (no seeds: single-node ring → ACTIVE)
```

- **ACTIVE** nodes respond to all API calls and run periodic maintenance.
- **ISOLATED** nodes respond only to `GET /chord/ping` and `GET /chord/identity` while attempting to rejoin via the Tracker.
- **LEAVING** nodes return `503 NODE_LEAVING` to routing requests while notifying their neighbors.

## Tracker API

All requests and responses use `Content-Type: application/json`. Node IDs are 40-character lowercase hex strings.

| Method   | Path                                | Description                                                                 |
| -------- | ----------------------------------- | --------------------------------------------------------------------------- |
| `GET`    | `/tracker/health`                   | Tracker liveness check                                                      |
| `GET`    | `/tracker/stats`                    | Global ring health summary                                                  |
| `POST`   | `/tracker/nodes`                    | Register a node (optionally includes v2.0 certificate)                      |
| `GET`    | `/tracker/nodes`                    | List all known nodes (paginated); full data requires admin token            |
| `GET`    | `/tracker/nodes/seeds`              | Fetch random bootstrap seeds                                                |
| `GET`    | `/tracker/nodes/:node_id`           | Get a specific node record; full data requires admin token                  |
| `DELETE` | `/tracker/nodes/:node_id`           | Deregister a node (graceful leave)                                          |
| `POST`   | `/tracker/nodes/:node_id/heartbeat` | Report node liveness and ring state                                         |
| `GET`    | `/tracker/crl`                      | Fetch the current Certificate Revocation List (v2.0)                        |
| `POST`   | `/tracker/crl`                      | Upload a new CA-signed CRL (v2.0)                                           |
| `GET`    | `/tracker/regions`                  | List known regions and node counts (v3.0); requires admin token             |
| `GET`    | `/tracker/admin/verify`             | Verify admin token validity                                                 |
| `GET`    | `/tracker/policy`                   | Return vnode policy limits                                                  |
| `GET`    | `/tracker/stable_base`              | Return configured stable-base member liveness and degraded/emergency status |

`GET /tracker/nodes` and `GET /tracker/nodes/:node_id` return all fields when the request includes `Authorization: Bearer <ADMIN_SECRET>`; unauthenticated requests receive only `node_id` with all other fields set to `null`.

`GET /tracker/nodes` also accepts a `?region=<label>` query parameter (v3.0) to filter by region (admin only).

### Key request/response shapes

**Register — `POST /tracker/nodes`**

```json
{
  "node_id": "<40-hex>",
  "uri": "https://node1.example.com",
  "certificate": { "...": "optional; verified against CA_PUBLIC_KEY_BASE64 when configured" }
}
```

**Seeds — `GET /tracker/nodes/seeds?count=5&exclude=<node_id>&include_cert=true`**

```json
{
  "seeds": [
    {
      "node_id": "...",
      "uri": "https://node2.example.com",
      "certificate": { "...": "included when ?include_cert=true and cert is stored" }
    }
  ],
  "total_known": 15,
  "note": "Nodes selected randomly from active list"
}
```

**Heartbeat — `POST /tracker/nodes/:node_id/heartbeat`**

```json
{
  "status": "ACTIVE",
  "successor_id": "<40-hex>",
  "predecessor_id": "<40-hex>",
  "successor_list_size": 3,
  "successor_list_capacity": 5,
  "predecessor_list_size": 3,
  "finger_table_coverage": 0.85,
  "uptime_seconds": 3600,
  "maintenance_cycles": 60,
  "cert_expires_at": 1779926400,
  "region": "us-east",
  "maintenance_mode": "ACTIVE_MAINTENANCE",
  "cache_hits": 120,
  "cache_misses": 30,
  "cache_size": 50
}
```

All fields are optional; omitted fields leave the stored value unchanged. `maintenance_mode` signals the node is running active stabilisation (`"ACTIVE_MAINTENANCE"`).

**Stats — `GET /tracker/stats`**

```json
{
  "anchor_nodes": {
    "total_nodes": 15,
    "active_nodes": 13,
    "isolated_nodes": 1,
    "leaving_nodes": 1,
    "stale_nodes": 2,
    "avg_finger_table_coverage": 0.82,
    "avg_uptime_seconds": 1800,
    "oldest_node_joined_at": "2026-05-01T00:00:00Z",
    "newest_node_joined_at": "2026-05-30T11:00:00Z",
    "expiring_cert_nodes": 2,
    "active_maintenance_nodes": 3,
    "avg_cache_hit_rate": 0.8
  },
  "vnodes": {
    "total_nodes": 40,
    "active_nodes": 37,
    "isolated_nodes": 2,
    "leaving_nodes": 1,
    "stale_nodes": 4,
    "avg_finger_table_coverage": 0.79,
    "avg_uptime_seconds": 1600,
    "oldest_node_joined_at": "2026-05-01T00:05:00Z",
    "newest_node_joined_at": "2026-05-30T11:05:00Z",
    "expiring_cert_nodes": 0,
    "active_maintenance_nodes": 8,
    "avg_cache_hit_rate": 0.76
  },
  "tracker_uptime_seconds": 7200,
  "stale_threshold_seconds": 600,
  "stats_generated_at": "2026-05-30T12:00:00Z"
}
```

- `anchor_nodes` — summary data from registered anchor records in the `nodes` table.
- `vnodes` — summary data from virtual node records in the `vnodes` table.
- `expiring_cert_nodes` — nodes whose `cert_expires_at` is within the next 30 days; this is always `0` for `vnodes` because vnode records do not store certificates.
- `active_maintenance_nodes` — nodes currently reporting `maintenance_mode = "ACTIVE_MAINTENANCE"`.
- `avg_cache_hit_rate` — mean `cache_hits / (cache_hits + cache_misses)` across nodes that reported both values; `null` if no data.

Nodes not seen within `STALE_THRESHOLD_SECONDS` (default 600 s) are counted as `stale_nodes`. The Tracker never probes nodes actively; it relies entirely on heartbeat reports. The default covers the slowest client heartbeat interval (quiet mode: 300 s) with margin for ticker granularity, clock skew, and one missed heartbeat.

**Stable base — `GET /tracker/stable_base`**

```json
{
  "stable_base_min_size": 6,
  "configured_count": 6,
  "live_count": 6,
  "degraded": false,
  "emergency": false,
  "emergency_threshold": 4,
  "stale_threshold_seconds": 600,
  "checked_at": "2026-06-05T12:00:00Z",
  "members": [
    {
      "node_id": "<40-hex>",
      "uri": "https://anchor-a.example.com",
      "registered": true,
      "status": "ACTIVE",
      "last_seen": "2026-06-05T11:59:30Z",
      "live": true
    }
  ]
}
```

Stable-base member URIs come from `STABLE_BASE_MEMBERS`. Liveness is computed on demand from tracker records: a member is live only when it is registered, reports `ACTIVE`, and has `last_seen` within `STALE_THRESHOLD_SECONDS`.

**CRL — `GET /tracker/crl`**

```json
{
  "version": 1,
  "updated_at": 1748390400,
  "revoked_node_ids": ["a94a8fe5ccb19ba61c4c0873d391e987982fbbd3"],
  "signature": "<base64url CA Ed25519 signature>"
}
```

**Upload CRL — `POST /tracker/crl`**

Send the same CRL JSON object. The tracker verifies the CA signature and rejects uploads with a version number not strictly greater than the current stored version.

### Error format

```json
{ "error": { "code": "ERROR_CODE", "message": "Human-readable description", "detail": {} } }
```

Common codes: `INVALID_REQUEST` (400), `INVALID_CERTIFICATE` (400), `NODE_NOT_FOUND` (404), `ID_COLLISION` (409), `RATE_LIMITED` (429), `NOT_FOUND` (404, CRL not yet uploaded).

## Authentication (v2.0)

Node certificate verification is **opt-in** and controlled by the `CA_PUBLIC_KEY_BASE64` environment variable.

### How It Works

When `CA_PUBLIC_KEY_BASE64` is set:

- **`POST /tracker/nodes`** — if a `certificate` field is present in the body, it is verified against the CA public key (signature, validity period, URI/node_id consistency). Only nodes with valid certificates are registered. Their `cert_expires_at` is stored for expiry monitoring.
- **`GET /tracker/nodes/seeds?include_cert=true`** — returns each seed's stored certificate so joining nodes can pre-warm their cert cache before making peer-to-peer calls.
- **`GET /tracker/stats`** — reports `expiring_cert_nodes` (certificates expiring within 30 days).
- **`GET /tracker/crl`** — nodes poll this every maintenance cycle to pick up revocations.
- **`POST /tracker/crl`** — CA operator uploads a signed CRL; the tracker stores it after verifying the CA signature.

If `CA_PUBLIC_KEY_BASE64` is absent or empty, certificate fields are silently ignored and all existing v1.0 behaviour is preserved.

### Certificate Format (v2.0)

```json
{
  "version": 1,
  "node_id": "a94a8fe5ccb19ba61c4c0873d391e987982fbbd3",
  "uri": "https://node1.example.com",
  "public_key": "<base64url 32-byte Ed25519 public key>",
  "issued_at": 1748390400,
  "expires_at": 1779926400,
  "signature": "<base64url 64-byte CA Ed25519 signature>"
}
```

`node_id` must equal `SHA-1(normalized_uri)` — the tracker enforces this. Verification uses the Web Crypto API (`crypto.subtle.verify` with `Ed25519`).

### Setting the CA Public Key

Both `CA_PUBLIC_KEY_BASE64` and `ADMIN_SECRET` are stored in the Cloudflare Secrets Store (not `wrangler secret`). After creating a Secrets Store and filling in the `store_id` in your `wrangler.jsonc`:

```sh
# Create the CA key secret
wrangler secrets-store secret create <store_id> \
  --name chord-dht-tracker-ca-public-key \
  --scopes workers --remote
# Paste the base64url-encoded 32-byte CA Ed25519 public key when prompted

# Create the admin secret
wrangler secrets-store secret create <store_id> \
  --name chord-dht-tracker-admin-secret \
  --scopes workers --remote
# Paste any strong shared secret string when prompted
```

For local dev, add to `.dev.vars`:

```
CA_PUBLIC_KEY_BASE64=<base64url-32-bytes>
ADMIN_SECRET=<your-local-secret>
```

## Admin Authentication

Admin access unlocks full node data and the `/tracker/regions` endpoint.

Pass `Authorization: Bearer <ADMIN_SECRET>` on any request to authenticate as admin. The token is verified using a constant-time HMAC comparison against the `ADMIN_SECRET` Secrets Store binding.

Use `GET /tracker/admin/verify` to confirm a token is valid before storing it:

```sh
curl -H "Authorization: Bearer <token>" https://<tracker-host>/tracker/admin/verify
# {"admin": true}
```

If `ADMIN_SECRET` is absent or set to `UNCONFIGURED`, all admin-auth checks return `false` and the endpoint returns `401`.

## Dashboard

A Vite + React SPA (`apps/web/`) is served as Cloudflare Workers Assets and shows:

- **Stats panel** — separate anchor-node and vnode summary groups with status counts, stale counts, average finger table coverage, active maintenance count, and average cache hit rate
- **Ring visualization** — SVG circle plot of all nodes positioned by their SHA-1 ID angle, color-coded by status
- **Node table** — sortable list; click a row to open the detail panel
- **Node detail panel** — full ring-state breakdown for a selected node (successor/predecessor, finger table coverage, uptime, maintenance mode, cache stats)
- **Admin login** — enter `ADMIN_SECRET` via the Login button; unlocks full node data, region filter, and the detail panel fields that are otherwise masked
- **Region filter** — dropdown (admin only) to restrict the node list and ring view to a single region
- **Pause/Resume** — halt auto-refresh without reloading the page

The dashboard polls `GET /tracker/nodes` and `GET /tracker/stats` on a configurable interval (default 5 s). `GET /tracker/regions` is fetched in admin mode to populate the region filter.

## Project Layout

```
apps/
  api/                         Cloudflare Worker (Tracker API)
    src/
      index.ts                 Worker entry point
      auth.ts                  Web Crypto helpers: cert verify, CRL verify, admin auth, URI normalise + SHA-1 hash
      workers/
        ChordDHTTrackerWorker.ts  Hono app + route registration
      endpoints/               File-routed handlers (one file = one HTTP method)
        tracker/health/GET.ts
        tracker/stats/GET.ts
        tracker/nodes/GET.ts
        tracker/nodes/POST.ts
        tracker/nodes/seeds/GET.ts
        tracker/nodes/[node_id]/GET.ts
        tracker/nodes/[node_id]/DELETE.ts
        tracker/nodes/[node_id]/heartbeat/POST.ts
        tracker/crl/GET.ts
        tracker/crl/POST.ts
        tracker/regions/GET.ts
        tracker/admin/verify/GET.ts
        tracker/stable_base/GET.ts
      generated/
        spa-shell.ts           Auto-generated SPA shell stub (postinstall)
      db.ts                    D1 access helpers, config reads, CA key import/cache
      errors.ts                errorResponse helper
      types.ts                 TrackerNodeRecord, PublicTrackerNodeRecord, NodeInfo, HeartbeatBody, Certificate, sanitizeNode
      env.d.ts                 Cloudflare env type declarations
    wrangler.template.jsonc    Worker config template
  web/                         Vite React dashboard (Workers Assets)
    src/
      SpaApp.tsx               Root component
      components/
        RingVisualization.tsx  SVG ring diagram
        NodeTable.tsx          Node list
        StatsPanel.tsx         Aggregate metrics
        NodeDetailPanel.tsx    Per-node ring-state drawer
        LoginModal.tsx         Admin login dialog
      api.ts                   Tracker API client
      types.ts                 Shared frontend types
      constants.ts             Refresh interval and other constants
      utils.ts                 Shared utilities
migrations/
  0001_initial.sql             Nodes and tracker_meta tables
  0002_auth.sql                cert_json, cert_expires_at columns; crl table
  0003_region.sql              region column on nodes
  0004_successor_list_capacity.sql  successor_list_capacity column on nodes
  0005_v3_metrics.sql          maintenance_mode, cache_hits, cache_misses, cache_size, predecessor_list_size columns
test/                          Vitest suites
```

## Development

**Prerequisites:** Node.js, pnpm, a Cloudflare account with D1 and Workers enabled.

```bash
pnpm install
pnpm run typegen        # generate TypeScript types from wrangler bindings
pnpm run dev            # start local Worker dev server
pnpm run typecheck      # TypeScript type-check
pnpm run test           # run Vitest suite
pnpm run lint           # ESLint
pnpm run build          # production build
pnpm run deploy         # deploy Worker + Pages to Cloudflare
```

Copy `apps/api/wrangler.template.jsonc` to `wrangler.jsonc` and fill in your D1 `database_id` before deploying. Apply migrations with `pnpm run migrate:local` (local) or `pnpm run migrate:remote` (production).

**Worker `vars` (set in `wrangler.jsonc`):**

| Var                       | Default   | Description                                                                                                                          |
| ------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `MAX_NODES`               | `1000`    | Maximum nodes stored; evicts oldest by `last_seen` when exceeded                                                                     |
| `STALE_THRESHOLD_SECONDS` | `600`     | Seconds without a heartbeat before a node is counted as stale; must exceed the slowest client heartbeat interval (quiet mode: 300 s) |
| `MAX_VNODES_PER_ANCHOR`   | `8`       | Maximum inline vnode records accepted per anchor registration; reported by `GET /tracker/policy`                                     |
| `MIN_ANCHOR_RATIO`        | `0.3`     | Minimum physical anchor-node ratio reported by `GET /tracker/policy`                                                                 |
| `SERVE_SPA_FROM_WORKER`   | `false`   | Set to `true` to serve the SPA from the Worker instead of Workers Assets                                                             |
| `STABLE_BASE_MEMBERS`     | _(empty)_ | Comma-separated stable-base physical anchor HTTPS URIs for `GET /tracker/stable_base`                                                |
| `STABLE_BASE_MIN_SIZE`    | `6`       | Minimum live stable-base anchor count; default matches `r=5` plus one                                                                |

**Secrets Store bindings (configured via Cloudflare dashboard or `wrangler secrets-store`):**

| Binding                | Secret name                       | Description                                                                                         |
| ---------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------- |
| `CA_PUBLIC_KEY_BASE64` | `chord-dht-tracker-ca-public-key` | CA Ed25519 public key (base64url, 32 bytes); enables v2.0 cert verification when set                |
| `ADMIN_SECRET`         | `chord-dht-tracker-admin-secret`  | Shared token for admin API and dashboard login; if absent or `UNCONFIGURED`, admin auth is disabled |

## Chord Protocol Summary

This Tracker supports nodes that implement the Chord protocol as described in [Stoica et al., ACM SIGCOMM 2001](https://pdos.csail.mit.edu/papers/ton:chord/paper-ton.pdf). The expected Node API surface (implemented by each DHT node, not this Tracker) is:

| Method | Path                    | Description                                                       |
| ------ | ----------------------- | ----------------------------------------------------------------- |
| `GET`  | `/chord/identity`       | Node identity (responds even when ISOLATED)                       |
| `GET`  | `/chord/state`          | Full Chord state: finger table, successor list, predecessor       |
| `GET`  | `/chord/ping`           | Liveness probe (5 s timeout, responds even when ISOLATED)         |
| `POST` | `/chord/find_successor` | Iterative successor lookup (returns `found`/`next_hop`)           |
| `GET`  | `/chord/predecessor`    | Returns current predecessor or `null`                             |
| `POST` | `/chord/rectify`        | v5 predecessor correction with current-predecessor liveness check |
| `POST` | `/chord/notify`         | Backwards-compatible alias for `/chord/rectify` when enabled      |
| `GET`  | `/chord/successor_list` | Returns up to `r = 5` successor entries by default                |
| `POST` | `/chord/join`           | Bootstrap entry point; internally calls `find_successor`          |
| `POST` | `/chord/leave`          | Graceful leave notification to a neighbor                         |
| `GET`  | `/chord/finger_table`   | Full 160-entry finger table (debug)                               |
| `GET`  | `/chord/invariant`      | v5 successor-list invariant report (debug)                        |

`find_successor` uses **iterative** (not recursive) mode: a node returns `next_hop` to the caller, which drives the hop loop itself. HTTP call depth is always 1, not O(log N).

v5.0 nodes extend `GET /chord/state` with `successor_list_valid`, `last_invariant_check`, `is_stable_base_member`, and `snapshot_timestamp`. Stabilize uses this state snapshot to avoid racing separate predecessor and successor-list RPCs.

## Learning Extensions

Suggested experiments after implementing the base protocol:

1. **Ring visualizer** — already built in this repo's dashboard
2. **Finger table validator** — verify each `finger[i].node` is the true Chord successor of `finger[i].start`
3. **Crash & recovery observation** — kill a node and watch the ~2-minute self-healing sequence
4. **Adjust `r`** — raise successor list size to 5 or 10; simulate killing 4 consecutive nodes
5. **Add KV storage** — implement `PUT /data/{key}` and `GET /data/{key}` routed to the responsible node
6. **Route tracing** — add `trace_id` to `find_successor` and collect per-hop latency; verify O(log N) empirically
7. **Certificate rotation** — issue a new cert without restarting the node; observe CRL propagation across the ring

## License

MIT
