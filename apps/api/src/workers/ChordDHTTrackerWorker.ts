import { isD1DailyLimitError, openSession, readBookmark, withBookmark } from '@rexezuge/d1';
import { apiKeyAuth, createApiApp } from '@rexezuge/http/hono';
import type { ApiApp } from '@rexezuge/http/hono';
import { AbstractEntrypointWorker } from '@rexezuge/runtime';
import { AppConfiguration } from '@chord-dht-tracker/backend-runtime/config';
import { Tokens } from '@chord-dht-tracker/backend-services/composition';
import { trackerContract } from '@chord-dht-tracker/contracts';
import { getCrl, uploadCrl } from '@/handlers/crl';
import { deleteNode, getNode, heartbeat, listNodes, listSeeds, registerNode } from '@/handlers/nodes';
import { scopeFor } from '@/handlers/support';
import { geo, health, policy, regions, stableBase, stats } from '@/handlers/tracker';
import { SPA_HTML } from '@/generated/spa-shell';

/**
The deployed Worker: the tracker HTTP API, the optionally embedded SPA shell, and the cron entry that forwards to the
`CRON_TASKS` Durable Object.

`createApiApp` owns the middleware order (request id and logger, security headers, hardening, D1 bookmarks, auth,
routes) and the error envelope. What is this repository's is below.

**Security model.** There is no cookie and no Cloudflare Access surface here, so nothing is ambient:
- DHT nodes are non-browser clients. They call `/tracker/*` with no credentials; registration may carry a CA-signed
  certificate that the service verifies, and a CRL upload is accepted only with a valid CA signature.
- The dashboard unlocks full node data with `Authorization: Bearer <ADMIN_SECRET>` (constant-time compared in
  `AuthService`). `/tracker/admin/*` is fail-closed through `apiKeyAuth`; the list and detail endpoints are public and
  mask every field but `node_id` unless the header is valid.
- Every response under `/tracker/` is `Cache-Control: no-store`.
- The kit guards apply to `/tracker/*`: methods, a 1 MiB body ceiling and JSON-only mutations (415 otherwise). The origin
  guard keeps its default `/user/*` scope, which this Worker does not serve: a bearer header is not sent by a
  cross-site form, so there is no CSRF to defend and the nodes send no `Origin`.
- CORS is off, so browsers can only call the tracker from its own origin (the Pages proxy forwards `/tracker/*`).
*/
class ChordDHTTrackerWorker extends AbstractEntrypointWorker {
  protected readonly app: ApiApp<Env>;

  constructor() {
    super();
    this.app = createApiApp<Env>({
      sensitivePaths: ['/tracker/'],
      hardening: { contentType: { paths: ['/tracker/*'] } },
      d1: { binding: 'DB', bookmarks: { openSession, readBookmark, withBookmark }, paths: ['/tracker/*'] },
      errors: { dailyLimit: isD1DailyLimitError },
      docs: { info: { title: 'Chord DHT Tracker API', version: '1' } },
      auth: {
        '/tracker/admin/*': apiKeyAuth<Env>({
          verify: async (c) => ((await scopeFor(c.env).get(Tokens.AuthService).isAdmin(c.req.raw)) ? { keyId: 'admin' } : null),
        }),
      },
      routes: (_app, { hono, registerContract }) => {
        registerContract(trackerContract, {
          health: (_input, c) => health(c.env),
          stats: (_input, c) => stats(c.env),
          registerNode: ({ body }, c) => registerNode(c.env, body),
          listSeeds: ({ query }, c) => listSeeds(c.env, query),
          listNodes: ({ query }, c) => listNodes(c.env, c.req.raw, query),
          getNode: ({ params }, c) => getNode(c.env, c.req.raw, params.node_id),
          deleteNode: ({ params }, c) => deleteNode(c.env, params.node_id),
          heartbeat: ({ params, body }, c) => heartbeat(c.env, params.node_id, body),
          getCrl: (_input, c) => getCrl(c.env),
          uploadCrl: ({ body }, c) => uploadCrl(c.env, body),
          adminVerify: () => ({ admin: true }),
          regions: (_input, c) => regions(c.env),
          geo: (_input, c) => geo(c.req.raw),
          policy: (_input, c) => policy(c.env),
          stableBase: (_input, c) => stableBase(c.env),
        });

        // The embedded SPA shell, only when the Worker is the SPA host. An unmatched API path is a JSON 404, never HTML.
        hono.get('*', (c) => {
          const path = new URL(c.req.url).pathname;
          const serveSpa = AppConfiguration.fromEnv(c.env).isServeSpaFromWorker();
          return serveSpa && !path.startsWith('/tracker/') ? c.html(SPA_HTML) : c.notFound();
        });
      },
    });
  }

  protected onRequest(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    return Promise.resolve(this.app.fetch(request, env, ctx));
  }

  // The kit forwards every cron tick to the `global` instance of this namespace.
  protected override cronTasksNamespace(env: Env): DurableObjectNamespace {
    return env.CRON_TASKS;
  }
}

export { ChordDHTTrackerWorker };
