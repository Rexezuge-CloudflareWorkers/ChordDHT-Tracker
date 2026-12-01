import { describe, expect, it } from 'vitest';
import { ChordDHTTrackerWorker } from '@/workers';
import { createD1, createStmt } from '../mocks/d1';
import { createEnv } from '../mocks/env';

/**
What `createApiApp` adds around the tracker routes: the kit guards on `/tracker/*`, the response headers, the error
boundary and the documented admin surface. Each case is a behaviour change from the pre-kit Worker.
*/
const ctx = {} as ExecutionContext;
const JSON_HEADERS = { 'Content-Type': 'application/json' };

function call(request: Request, env: Env = createEnv(createD1())): Promise<Response> {
  return new ChordDHTTrackerWorker().fetch(request, env, ctx);
}

async function exception(res: Response): Promise<{ Type: string; Message: string }> {
  return ((await res.json()) as { Exception: { Type: string; Message: string } }).Exception;
}

describe('kit guards on /tracker/*', () => {
  it('rejects a non-JSON mutation with 415 (was parsed as JSON whatever its type)', async () => {
    const res = await call(
      new Request('http://localhost/tracker/nodes', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{}' }),
    );
    expect(res.status).toBe(415);
    expect((await exception(res)).Type).toBe('UnsupportedMediaType');
  });

  it('rejects a body with no content type with 415', async () => {
    const res = await call(new Request('http://localhost/tracker/crl', { method: 'POST', body: '{}' }));
    expect(res.status).toBe(415);
  });

  it('admits a body-less mutation that declares Content-Length: 0 (a node deregistering)', async () => {
    const db = createD1(createStmt({ firstResult: null }), createStmt({ changes: 0 }));
    const res = await call(new Request(`http://localhost/tracker/nodes/${'a'.repeat(40)}`, { method: 'DELETE' }), createEnv(db));
    expect(res.status).not.toBe(415);
  });

  it('rejects a body over the 1 MiB ceiling with 413', async () => {
    const big = JSON.stringify({ node_id: 'a'.repeat(40), pad: 'x'.repeat(1024 * 1024) });
    const res = await call(new Request('http://localhost/tracker/nodes', { method: 'POST', headers: JSON_HEADERS, body: big }));
    expect(res.status).toBe(413);
  });

  it('refuses a verb no tracker route serves with a JSON error', async () => {
    const res = await call(new Request('http://localhost/tracker/health', { method: 'PUT', headers: JSON_HEADERS, body: '{}' }));
    expect([404, 405]).toContain(res.status);
    expect((await exception(res)).Type).toMatch(/NotFound|MethodNotAllowed/);
  });

  it('does not require an Origin on a node mutation (nodes are not browsers)', async () => {
    const res = await call(new Request('http://localhost/tracker/nodes', { method: 'POST', headers: JSON_HEADERS, body: '{}' }));
    expect(res.status).toBe(400);
  });

  it('answers validation failures as a 400 envelope', async () => {
    const res = await call(
      new Request('http://localhost/tracker/nodes', {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({ node_id: 'nope', uri: 'http://x' }),
      }),
    );
    expect(res.status).toBe(400);
    expect((await exception(res)).Type).toBe('BadRequest');
  });
});

describe('response headers', () => {
  it('marks every /tracker response no-store with the security headers and a request id', async () => {
    const startedAt = new Date().toISOString();
    const db = createD1(createStmt(), createStmt({ firstResult: { value: startedAt } }));
    const res = await call(new Request('http://localhost/tracker/health'), createEnv(db));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('no-store');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-request-id')).toBeTruthy();
  });

  it('keeps no-store on an error answer', async () => {
    const res = await call(new Request('http://localhost/tracker/nodes', { method: 'POST', headers: JSON_HEADERS, body: '{}' }));
    expect(res.headers.get('cache-control')).toContain('no-store');
  });

  it('sends no CORS headers: the tracker is same-origin for browsers', async () => {
    const res = await call(new Request('http://localhost/tracker/policy', { headers: { Origin: 'https://evil.example' } }));
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('error boundary', () => {
  function failingDb(message: string): D1Database {
    const db = createD1();
    (db.prepare as unknown as { mockReset: () => void }).mockReset();
    (db.prepare as unknown as { mockImplementation: (f: () => never) => void }).mockImplementation(() => {
      throw new Error(message);
    });
    return db;
  }

  it('masks a database failure as a 500 that leaks neither table nor message', async () => {
    const res = await call(new Request('http://localhost/tracker/health'), createEnv(failingDb('no such table nodes_secret')));
    expect(res.status).toBe(500);
    const body = await exception(res);
    expect(body.Type).toBe('DatabaseError');
    expect(body.Message).not.toContain('nodes_secret');
  });

  it('answers a retryable database failure as 503 (was 500)', async () => {
    const res = await call(new Request('http://localhost/tracker/health'), createEnv(failingDb('database is locked')));
    expect(res.status).toBe(503);
    expect((await exception(res)).Type).toBe('ServiceUnavailable');
  });
});

describe('unmatched paths', () => {
  it('answers an unknown /tracker path with a JSON 404 even when the Worker hosts the SPA', async () => {
    const env = createEnv(createD1(), true, null, { SERVE_SPA_FROM_WORKER: 'true' });
    const res = await call(new Request('http://localhost/tracker/nope'), env);
    expect(res.status).toBe(404);
    expect((await exception(res)).Type).toBe('NotFound');
  });

  it('serves the SPA shell with a script-src self policy only when SERVE_SPA_FROM_WORKER is true', async () => {
    const hosted = await call(
      new Request('http://localhost/dashboard'),
      createEnv(createD1(), true, null, { SERVE_SPA_FROM_WORKER: 'true' }),
    );
    expect(hosted.status).toBe(200);
    const csp = hosted.headers.get('content-security-policy') ?? '';
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);

    const notHosted = await call(new Request('http://localhost/dashboard'));
    expect(notHosted.status).toBe(404);
  });
});

describe('admin surface', () => {
  const verify = (headers: Record<string, string> = {}) =>
    call(new Request('http://localhost/tracker/admin/verify', { headers }), createEnv(createD1(), true, 'test-secret'));

  it('is fail-closed without a bearer token', async () => {
    expect((await verify()).status).toBe(401);
  });

  it('rejects a wrong token and a non-bearer scheme', async () => {
    expect((await verify({ Authorization: 'Bearer wrong' })).status).toBe(401);
    expect((await verify({ Authorization: 'Basic test-secret' })).status).toBe(401);
  });

  it('never accepts the placeholder secret', async () => {
    const res = await call(
      new Request('http://localhost/tracker/admin/verify', { headers: { Authorization: 'Bearer UNCONFIGURED' } }),
      createEnv(createD1(), true, 'UNCONFIGURED'),
    );
    expect(res.status).toBe(401);
  });

  it('documents the contract, with the admin route as an authenticated operation', async () => {
    const res = await call(new Request('http://localhost/openapi.json'));
    expect(res.status).toBe(200);
    const doc = (await res.json()) as { paths: Record<string, Record<string, { security?: unknown[] }>> };
    expect(Object.keys(doc.paths)).toContain('/tracker/nodes/{node_id}/heartbeat');
    expect(doc.paths['/tracker/admin/verify']?.get?.security?.length).toBeGreaterThan(0);
    expect(doc.paths['/tracker/health']?.get?.security).toBeUndefined();
  });
});
