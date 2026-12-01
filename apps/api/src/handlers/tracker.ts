import { Tokens } from '@chord-dht-tracker/backend-services/composition';
import { scopeFor } from './support';

async function health(env: Env) {
  const now = new Date();
  const nowIso = now.toISOString();
  const metaDAO = await scopeFor(env).get(Tokens.MetaDAO)();
  const startedAt = await metaDAO.ensureStartedAt(nowIso);
  const uptimeSeconds = Math.floor((now.getTime() - new Date(startedAt).getTime()) / 1000);
  return { status: 'ok', uptime_seconds: uptimeSeconds, timestamp: nowIso };
}

function stats(env: Env) {
  return scopeFor(env).get(Tokens.StatsService).getStats();
}

function regions(env: Env) {
  return scopeFor(env).get(Tokens.NodeService).regionCounts();
}

function policy(env: Env) {
  const config = scopeFor(env).get(Tokens.AppConfig);
  return { max_vnodes_per_anchor: config.getMaxVNodesPerAnchor(), min_anchor_ratio: config.getMinAnchorRatio() };
}

function stableBase(env: Env) {
  return scopeFor(env).get(Tokens.StableBaseService).getStableBase();
}

/**
Region and country from Cloudflare's request metadata. `cf.region` / `cf.country` are null for Orange-to-Orange
requests where the node's domain is also Cloudflare-proxied; `cf-ipcountry` is always set from the connecting IP and
survives the O2O proxy chain.
*/
function geo(request: Request) {
  const cf = (request as unknown as { cf?: { region?: string | null; country?: string | null } }).cf ?? {};
  return { region: cf.region ?? null, country: cf.country ?? request.headers.get('cf-ipcountry') ?? null };
}

export { geo, health, policy, regions, stableBase, stats };
