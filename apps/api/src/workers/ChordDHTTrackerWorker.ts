import { Hono } from 'hono';
import { fromHono, HonoOpenAPIRouterType } from 'chanfana';
import { AbstractEntrypointWorker } from '@rexezuge/runtime';
import { AppConfiguration } from '@chord-dht-tracker/backend-runtime/config';
import { openSession, readBookmark, withBookmark } from '@rexezuge/d1';
import {
  HealthGetRoute,
  StatsGetRoute,
  NodesGetRoute,
  NodesPostRoute,
  NodesSeedsGetRoute,
  NodeGetRoute,
  NodeDeleteRoute,
  NodeHeartbeatPostRoute,
  CRLGetRoute,
  CRLPostRoute,
  AdminVerifyGetRoute,
  RegionsGetRoute,
  GeoGetRoute,
  PolicyGetRoute,
  StableBaseGetRoute,
} from '@/endpoints';
import { SPA_HTML } from '@/generated/spa-shell';

type AppRouter = HonoOpenAPIRouterType<{
  Bindings: Env;
}>;

class ChordDHTTrackerWorker extends AbstractEntrypointWorker {
  protected readonly app: AppRouter;

  constructor() {
    super();
    const app: Hono<{ Bindings: Env }> = new Hono<{ Bindings: Env }>();

    const openapi: AppRouter = fromHono(app, {
      docs_url: '/docs',
      openapi_url: '/openapi.json',
    });

    this.registerTrackerRoutes(openapi);

    app.get('*', (c) => {
      return AppConfiguration.fromEnv(c.env).isServeSpaFromWorker() ? c.html(SPA_HTML) : c.notFound();
    });

    this.app = openapi;
  }

  private registerTrackerRoutes(openapi: AppRouter): void {
    openapi.get('/tracker/health', HealthGetRoute);
    openapi.get('/tracker/stats', StatsGetRoute);
    openapi.post('/tracker/nodes', NodesPostRoute);
    openapi.get('/tracker/nodes/seeds', NodesSeedsGetRoute);
    openapi.get('/tracker/nodes', NodesGetRoute);
    openapi.get('/tracker/nodes/:node_id', NodeGetRoute);
    openapi.delete('/tracker/nodes/:node_id', NodeDeleteRoute);
    openapi.post('/tracker/nodes/:node_id/heartbeat', NodeHeartbeatPostRoute);
    openapi.get('/tracker/crl', CRLGetRoute);
    openapi.post('/tracker/crl', CRLPostRoute);
    openapi.get('/tracker/admin/verify', AdminVerifyGetRoute);
    openapi.get('/tracker/regions', RegionsGetRoute);
    openapi.get('/tracker/geo', GeoGetRoute);
    openapi.get('/tracker/policy', PolicyGetRoute);
    openapi.get('/tracker/stable_base', StableBaseGetRoute);
  }

  protected async onRequest(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const path: string = new URL(request.url).pathname;
    if (!ChordDHTTrackerWorker.shouldUseD1Session(path, env)) {
      return this.app.fetch(request, env, ctx);
    }

    const session = openSession(env.DB, readBookmark(request));
    const response: Response = await this.app.fetch(request, { ...env, DB: session }, ctx);
    return withBookmark(response, session);
  }

  // The kit forwards every cron tick to the `global` instance of this namespace.
  protected override cronTasksNamespace(env: Env): DurableObjectNamespace {
    return env.CRON_TASKS;
  }

  private static shouldUseD1Session(path: string, env: Env): boolean {
    if (!path.startsWith('/tracker/')) {
      return false;
    }
    const database = (env as { DB?: { withSession?: unknown } }).DB;
    return typeof database?.withSession === 'function';
  }
}

export { ChordDHTTrackerWorker };
