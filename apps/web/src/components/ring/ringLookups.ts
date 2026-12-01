import type { Point } from './RingTopology';
import { nodeDotRadius, nodePosition } from './RingTopology';
import type { RingData } from './useRingData';

interface RingLookups {
  nodePos: (id: string) => Point | null;
  nodeRadius: (id: string) => number;
}

/**
Position and dot radius of a node by id, over the ring's precomputed angle and node maps.
*/
function ringLookups(data: RingData): RingLookups {
  return {
    nodePos: (id) => nodePosition(data.angleMap, id),
    nodeRadius: (id) => nodeDotRadius(data.nodeMap.get(id)?.is_vnode),
  };
}

export { ringLookups };
export type { RingLookups };
