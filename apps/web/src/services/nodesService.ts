import { authHeaders, tracker } from '../api';
import type { NodesResponse, TrackerNodeRecord } from '../types';

export function fetchNodes(limit = 200, token?: string, region?: string): Promise<NodesResponse> {
  return tracker.listNodes(
    { query: { limit: String(limit), ...(region && { region }), ...(token && { include_vnodes: 'true' }) } },
    { headers: authHeaders(token) },
  );
}

export function fetchNode(nodeId: string, token?: string): Promise<TrackerNodeRecord> {
  return tracker.getNode({ params: { node_id: nodeId } }, { headers: authHeaders(token) });
}
