import { BadRequestError, ConflictError, InternalServerError, ServiceUnavailableError } from '@rexezuge/errors';
import { Tokens } from '@chord-dht-tracker/backend-services/composition';
import { scopeFor } from './support';

/**
The stored CRL is served byte for byte: it is the CA-signed document, so it is never re-serialised.
*/
async function getCrl(env: Env): Promise<Response> {
  const crlJson = await scopeFor(env).get(Tokens.CrlService).getLatest();
  return new Response(crlJson, { headers: { 'Content-Type': 'application/json' } });
}

async function uploadCrl(env: Env, body: { version: number; updated_at: number; revoked_node_ids: string[]; signature: string }) {
  try {
    return await scopeFor(env).get(Tokens.CrlService).upload(body);
  } catch (error: unknown) {
    if (error instanceof InternalServerError && error.message.includes('CA public key not configured')) {
      throw new ServiceUnavailableError('CA public key not configured');
    }
    // The service flags a stale version with a VERSION_CONFLICT prefix; the wire answer is a 409.
    if (error instanceof BadRequestError && error.message.startsWith('VERSION_CONFLICT:')) {
      throw new ConflictError(error.message.replace(/^VERSION_CONFLICT:\s*/, ''));
    }
    throw error;
  }
}

export { getCrl, uploadCrl };
