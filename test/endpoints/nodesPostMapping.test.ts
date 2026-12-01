import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BadRequestError, ConflictError } from '@rexezuge/errors';
import { registerNode } from '@/handlers/nodes';

const { registerAnchorOrVnode } = vi.hoisted(() => ({ registerAnchorOrVnode: vi.fn() }));

vi.mock('@chord-dht-tracker/backend-services/composition', () => ({
  Tokens: { NodeService: Symbol('test-NodeService') },
  createRequestScope: () => ({
    get: () => ({ registerAnchorOrVnode }),
  }),
}));

const env = { NODE_RATE_LIMITER: { limit: async () => ({ success: true }) } };

function post(body: { node_id: string; uri: string }) {
  return registerNode(env as unknown as Env, body);
}

describe('registerNode service-error mapping', () => {
  beforeEach(() => {
    registerAnchorOrVnode.mockReset();
  });

  it('maps ID_COLLISION to 409 Conflict', async () => {
    registerAnchorOrVnode.mockRejectedValueOnce(new BadRequestError('ID_COLLISION: vnode_id collides'));
    const error = await post({ node_id: 'a'.repeat(40), uri: 'https://node.example.com' }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ConflictError);
    expect(error).toMatchObject({ status: 409, type: 'Conflict', message: 'vnode_id collides' });
  });

  it('passes other BadRequestErrors through as 400', async () => {
    registerAnchorOrVnode.mockRejectedValueOnce(new BadRequestError('Anchor node not registered'));
    const error = await post({ node_id: 'a'.repeat(40), uri: 'https://node.example.com' }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(BadRequestError);
    expect(error).toMatchObject({ status: 400, type: 'BadRequest' });
  });

  it('answers 429 before touching the service when the node is rate limited', async () => {
    const limited = { NODE_RATE_LIMITER: { limit: () => Promise.resolve({ success: false }) } } as unknown as Env;
    const error = await registerNode(limited, { node_id: 'a'.repeat(40), uri: 'https://node.example.com' }).catch(
      (caught: unknown) => caught,
    );
    expect(error).toMatchObject({ status: 429, type: 'RateLimited' });
    expect(registerAnchorOrVnode).not.toHaveBeenCalled();
  });
});
