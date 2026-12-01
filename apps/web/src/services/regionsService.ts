import { tracker } from '../api';
import type { RegionsResponse } from '../types';

export function fetchRegions(): Promise<RegionsResponse> {
  return tracker.regions();
}
