import { BadRequestError, ConflictError, RateLimitedError } from '@rexezuge/errors';
import { NODE_ID_PATTERN } from '@chord-dht-tracker/shared';
import { Tokens } from '@chord-dht-tracker/backend-services/composition';
import type { HeartbeatBody } from '@chord-dht-tracker/shared';
import { asWireNode, intParam, scopeFor } from './support';

/**
Rate limiting stays in the handler (services own none). It runs before the service call so a rate-limited request
with a bad certificate surfaces 429.
*/
async function enforceNodeRateLimit(env: Env, nodeId: string): Promise<void> {
  const { success } = await env.NODE_RATE_LIMITER.limit({ key: nodeId });
  if (!success) {
    throw new RateLimitedError('Rate limit exceeded for this node');
  }
}

async function registerNode(env: Env, body: Record<string, unknown> & { node_id: string }) {
  await enforceNodeRateLimit(env, body.node_id);
  try {
    return await scopeFor(env).get(Tokens.NodeService).registerAnchorOrVnode(body);
  } catch (error: unknown) {
    // The service flags a vnode id collision with an ID_COLLISION prefix; the wire answer is a 409.
    if (error instanceof BadRequestError && error.message.startsWith('ID_COLLISION:')) {
      throw new ConflictError(error.message.replace(/^ID_COLLISION:\s*/, ''));
    }
    throw error;
  }
}

async function listNodes(
  env: Env,
  request: Request,
  query: { status?: string; region?: string; include_vnodes?: string; limit?: string; offset?: string },
) {
  const scope = scopeFor(env);
  const admin = await scope.get(Tokens.AuthService).isAdmin(request);
  const result = await scope.get(Tokens.NodeService).listNodes({
    status: query.status || undefined,
    region: query.region || undefined,
    includeVnodes: query.include_vnodes === 'true',
    limit: intParam(query.limit, 50, 1, 200),
    offset: intParam(query.offset, 0, 0, Number.MAX_SAFE_INTEGER),
    admin,
  });
  return { ...result, nodes: result.nodes.map((node) => asWireNode(node)) };
}

function listSeeds(env: Env, query: { count?: string; exclude?: string; include_cert?: string }) {
  const excludeIds = (query.exclude ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter((id) => NODE_ID_PATTERN.test(id));
  return scopeFor(env)
    .get(Tokens.NodeService)
    .getSeeds({ count: intParam(query.count, 5, 1, 20), excludeIds, includeCert: query.include_cert === 'true' });
}

async function getNode(env: Env, request: Request, nodeId: string) {
  const scope = scopeFor(env);
  const admin = await scope.get(Tokens.AuthService).isAdmin(request);
  return asWireNode(await scope.get(Tokens.NodeService).getById(nodeId, admin));
}

function deleteNode(env: Env, nodeId: string) {
  return scopeFor(env).get(Tokens.NodeService).deleteNode(nodeId);
}

/**
The route schema only bounds `vnode_heartbeats`; each entry is validated by the service (an unknown vnode is reported per
item, not fatal), so the schema's `unknown[]` is narrowed here exactly once.
*/
type HeartbeatInput = Omit<HeartbeatBody, 'vnode_heartbeats'> & { vnode_heartbeats?: unknown[] };

async function heartbeat(env: Env, nodeId: string, body: HeartbeatInput) {
  await enforceNodeRateLimit(env, nodeId);
  return scopeFor(env)
    .get(Tokens.NodeService)
    .heartbeat(nodeId, body as HeartbeatBody);
}

export { deleteNode, getNode, heartbeat, listNodes, listSeeds, registerNode };
