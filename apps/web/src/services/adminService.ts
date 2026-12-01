import { ServiceError } from '@rexezuge/errors';
import { authHeaders, tracker } from '../api';

/**
True for a valid admin token, false for one the tracker rejected (401/403). Any other failure (the tracker is down, the
network dropped) is thrown: a wrong password is not the same answer as "could not check".
*/
export async function verifyAdmin(token: string): Promise<boolean> {
  try {
    await tracker.adminVerify({}, { headers: authHeaders(token) });
    return true;
  } catch (error) {
    if (error instanceof ServiceError && (error.status === 401 || error.status === 403)) return false;
    throw error;
  }
}
