import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchNode, fetchNodes, fetchRegions, fetchStats, verifyAdmin } from '../../apps/web/src/services';

const ID = 'a'.repeat(40);

function stubFetch(status: number, body: unknown): ReturnType<typeof vi.fn> {
  const fn = vi.fn(() =>
    Promise.resolve(
      new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
    ),
  );
  vi.stubGlobal('fetch', fn);
  return fn;
}

function lastCall(fn: ReturnType<typeof vi.fn>): { url: URL; headers: Headers; method: string } {
  const [input, init] = fn.mock.calls.at(-1) as [RequestInfo | URL, RequestInit | undefined];
  const request = input instanceof Request ? input : new Request(new URL(String(input), 'http://localhost'), init);
  return { url: new URL(request.url), headers: new Headers(request.headers), method: request.method };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('node services', () => {
  it('lists nodes for a guest without a token or vnodes', async () => {
    const fetchFn = stubFetch(200, { nodes: [], total: 0, limit: 200, offset: 0 });
    await expect(fetchNodes()).resolves.toEqual({ nodes: [], total: 0, limit: 200, offset: 0 });
    const { url, headers } = lastCall(fetchFn);
    expect(url.pathname).toBe('/tracker/nodes');
    expect(url.searchParams.get('limit')).toBe('200');
    expect(url.searchParams.has('include_vnodes')).toBe(false);
    expect(headers.has('authorization')).toBe(false);
  });

  it('sends the admin token as a bearer header and asks for vnodes and a region', async () => {
    const fetchFn = stubFetch(200, { nodes: [], total: 0, limit: 10, offset: 0 });
    await fetchNodes(10, 'secret', 'eu');
    const { url, headers } = lastCall(fetchFn);
    expect(url.searchParams.get('region')).toBe('eu');
    expect(url.searchParams.get('include_vnodes')).toBe('true');
    expect(headers.get('authorization')).toBe('Bearer secret');
  });

  it('reads one node', async () => {
    const fetchFn = stubFetch(200, { node_id: ID });
    await expect(fetchNode(ID, 'secret')).resolves.toMatchObject({ node_id: ID });
    expect(lastCall(fetchFn).url.pathname).toBe(`/tracker/nodes/${ID}`);
  });

  it('decodes the error envelope into a ServiceError', async () => {
    stubFetch(404, { Exception: { Type: 'NotFound', Message: 'Node not found' } });
    await expect(fetchNode(ID)).rejects.toMatchObject({ status: 404, type: 'NotFound', message: 'Node not found' });
  });
});

describe('stats and regions', () => {
  it('fetches the ring stats', async () => {
    const fetchFn = stubFetch(200, { tracker_uptime_seconds: 5 });
    await expect(fetchStats()).resolves.toMatchObject({ tracker_uptime_seconds: 5 });
    expect(lastCall(fetchFn).url.pathname).toBe('/tracker/stats');
  });

  it('fetches the regions', async () => {
    const fetchFn = stubFetch(200, { regions: { eu: 2 } });
    await expect(fetchRegions()).resolves.toEqual({ regions: { eu: 2 } });
    expect(lastCall(fetchFn).url.pathname).toBe('/tracker/regions');
  });
});

describe('verifyAdmin', () => {
  it('is true for a valid token and sends it as a bearer header', async () => {
    const fetchFn = stubFetch(200, { admin: true });
    await expect(verifyAdmin('secret')).resolves.toBe(true);
    expect(lastCall(fetchFn).headers.get('authorization')).toBe('Bearer secret');
  });

  it.each([401, 403])('is false when the tracker answers %i', async (status) => {
    stubFetch(status, { Exception: { Type: 'Unauthorized', Message: 'no' } });
    await expect(verifyAdmin('wrong')).resolves.toBe(false);
  });

  it('throws when the tracker cannot be asked (a 503 is not a wrong password)', async () => {
    stubFetch(503, { Exception: { Type: 'ServiceUnavailable', Message: 'later' } });
    await expect(verifyAdmin('secret')).rejects.toMatchObject({ status: 503 });
  });
});
