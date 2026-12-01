import { defineContract, defineEndpoint } from '@rexezuge/contracts';
import { z } from 'zod';
import {
  CrlUploadBodySchema,
  HeartbeatBodySchema,
  NodeIdSchema,
  NodeListQuerySchema,
  RegisterNodeBodySchema,
  SeedNodesQuerySchema,
} from '@chord-dht-tracker/shared/schema';
import {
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
  TrackerNodeSchema,
} from './schemas';

const TAG = ['tracker'];
const nodeParams = z.object({ node_id: NodeIdSchema });

/**
Every endpoint is `auth: 'public'` except admin verify. The tracker has no cookie or Cloudflare Access surface:
nodes call it with no credentials (a node proves itself with its CA-signed certificate in the body), and the
dashboard unlocks full node data with `Authorization: Bearer <ADMIN_SECRET>`, checked in the handler. Because that
credential is an explicit header, never an ambient cookie, there is no CSRF surface for the origin guard to defend.

Order matters for Hono: `/tracker/nodes/seeds` is declared before `/tracker/nodes/:node_id`.
*/
const trackerContract = defineContract({
  health: defineEndpoint({
    method: 'GET',
    path: '/tracker/health',
    summary: 'Worker uptime and status',
    tags: TAG,
    auth: 'public',
    response: HealthResponseSchema,
  }),
  stats: defineEndpoint({
    method: 'GET',
    path: '/tracker/stats',
    summary: 'Ring-level aggregate statistics',
    tags: TAG,
    auth: 'public',
    response: StatsResponseSchema,
  }),
  registerNode: defineEndpoint({
    method: 'POST',
    path: '/tracker/nodes',
    summary: 'Register a node (anchor or vnode)',
    tags: TAG,
    auth: 'public',
    body: RegisterNodeBodySchema,
    response: RegisterResponseSchema,
    errors: { 409: 'The vnode id collides with another node', 429: 'Rate limit exceeded for this node' },
  }),
  listSeeds: defineEndpoint({
    method: 'GET',
    path: '/tracker/nodes/seeds',
    summary: 'Random seed nodes for bootstrapping',
    tags: TAG,
    auth: 'public',
    query: SeedNodesQuerySchema,
    response: SeedsResponseSchema,
  }),
  listNodes: defineEndpoint({
    method: 'GET',
    path: '/tracker/nodes',
    summary: 'List all nodes (paginated, optional status/region filter); full data requires the admin token',
    tags: TAG,
    auth: 'public',
    query: NodeListQuerySchema,
    response: NodesResponseSchema,
  }),
  getNode: defineEndpoint({
    method: 'GET',
    path: '/tracker/nodes/:node_id',
    summary: 'A node record; fields other than node_id are masked without the admin token',
    tags: TAG,
    auth: 'public',
    params: nodeParams,
    response: TrackerNodeSchema,
    errors: { 404: 'No such node' },
  }),
  deleteNode: defineEndpoint({
    method: 'DELETE',
    path: '/tracker/nodes/:node_id',
    summary: 'Deregister a node',
    tags: TAG,
    auth: 'public',
    params: nodeParams,
    response: DeleteResponseSchema,
    errors: { 404: 'No such node' },
  }),
  heartbeat: defineEndpoint({
    method: 'POST',
    path: '/tracker/nodes/:node_id/heartbeat',
    summary: 'Update node liveness and ring state',
    tags: TAG,
    auth: 'public',
    params: nodeParams,
    body: HeartbeatBodySchema,
    response: HeartbeatResponseSchema,
    errors: { 404: 'No such node', 429: 'Rate limit exceeded for this node' },
  }),
  getCrl: defineEndpoint({
    method: 'GET',
    path: '/tracker/crl',
    summary: 'The current Certificate Revocation List',
    tags: TAG,
    auth: 'public',
    response: CrlSchema,
    errors: { 404: 'No CRL available' },
  }),
  uploadCrl: defineEndpoint({
    method: 'POST',
    path: '/tracker/crl',
    summary: 'Upload a new CA-signed CRL',
    tags: TAG,
    auth: 'public',
    body: CrlUploadBodySchema,
    response: CrlUploadResponseSchema,
    errors: { 409: 'The CRL version is not newer than the stored one', 503: 'CA public key not configured' },
  }),
  adminVerify: defineEndpoint({
    method: 'GET',
    path: '/tracker/admin/verify',
    summary: 'Verify the admin token',
    tags: TAG,
    auth: 'apiKey',
    response: AdminVerifyResponseSchema,
  }),
  regions: defineEndpoint({
    method: 'GET',
    path: '/tracker/regions',
    summary: 'Known regions and node counts',
    tags: TAG,
    auth: 'public',
    response: RegionsResponseSchema,
  }),
  geo: defineEndpoint({
    method: 'GET',
    path: '/tracker/geo',
    summary: 'Request geolocation (region and country)',
    tags: TAG,
    auth: 'public',
    response: GeoResponseSchema,
  }),
  policy: defineEndpoint({
    method: 'GET',
    path: '/tracker/policy',
    summary: 'The vnode policy',
    tags: TAG,
    auth: 'public',
    response: PolicyResponseSchema,
  }),
  stableBase: defineEndpoint({
    method: 'GET',
    path: '/tracker/stable_base',
    summary: 'Stable-base member liveness and emergency threshold',
    tags: TAG,
    auth: 'public',
    response: StableBaseResponseSchema,
  }),
});

export { trackerContract };
