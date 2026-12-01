import { tracker } from '../api';
import type { StatsResponse } from '../types';

export function fetchStats(): Promise<StatsResponse> {
  return tracker.stats();
}
