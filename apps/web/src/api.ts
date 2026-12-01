import { trackerContract } from '@chord-dht-tracker/contracts';
import { createContractClient } from '@rexezuge/web';

/**
The typed tracker client. Every call is same-origin (the Pages proxy forwards `/tracker/*`), carries no cookies that
matter, and decodes the `{ Exception }` envelope into a `ServiceError` with `status` and `type`.
*/
const tracker = createContractClient(trackerContract, { baseUrl: '' });

/**
The admin token, as the one header the tracker reads it from. It lives in memory only, never in storage.
*/
function authHeaders(token?: string): HeadersInit | undefined {
  return token ? { Authorization: `Bearer ${token}` } : undefined;
}

export { authHeaders, tracker };
