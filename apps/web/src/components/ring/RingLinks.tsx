import type { TrackerNodeRecord } from '../../types';
import { CX, CY, lineVis, rttColor, shrinkToward } from './RingTopology';
import type { LayerKey } from './RingTopology';
import { ringLookups } from './ringLookups';
import type { RingData } from './useRingData';

interface RingLinksProps {
  nodes: TrackerNodeRecord[];
  data: RingData;
  visibleLayers: Record<LayerKey, boolean>;
  hoveredNodeId: string | null;
}

/**
Layers 1 to 4 of the ring: backup successor lines, primary successor lines, predecessor lines and the hover-only finger paths.
*/
export function RingLinks({ nodes, data, visibleLayers, hoveredNodeId }: RingLinksProps) {
  const { nodeIdSet, hoveredNode } = data;
  const { nodePos, nodeRadius } = ringLookups(data);

  return (
    <>
      {/* ── Layer 1: Backup successor lines (thin, RTT-colored) ── */}
      {visibleLayers.backupSuccessors &&
        nodes.map((node) => {
          if (!node.successor_list || node.successor_list.length <= 1) return null;
          // successor_list[0] is the primary (same as successor_id), draw [1:]
          return node.successor_list.slice(1).map((targetId) => {
            if (!nodeIdSet.has(targetId) || targetId === node.node_id) return null;
            const from = nodePos(node.node_id);
            const to = nodePos(targetId);
            if (!from || !to) return null;
            const end = shrinkToward(from.x, from.y, to.x, to.y, nodeRadius(targetId) + 3);
            const rtt = node.rtt_samples?.[targetId] ?? null;
            const color = rttColor(rtt, 0.55);
            const opacity = lineVis(hoveredNodeId, node.node_id, targetId, 1, 0.04);
            return (
              <line
                key={`succ-backup-${node.node_id}-${targetId}`}
                x1={from.x}
                y1={from.y}
                x2={end.x}
                y2={end.y}
                stroke={color}
                strokeWidth={0.8}
                opacity={opacity}
                markerEnd="url(#arrow-thin)"
                style={{ pointerEvents: 'none' }}
              />
            );
          });
        })}

      {/* ── Layer 2: Primary successor lines (thick, RTT-colored) ── */}
      {visibleLayers.primarySuccessor &&
        nodes.map((node) => {
          if (!node.successor_id || !nodeIdSet.has(node.successor_id) || node.successor_id === node.node_id) return null;
          const from = nodePos(node.node_id);
          const to = nodePos(node.successor_id);
          if (!from || !to) return null;
          const end = shrinkToward(from.x, from.y, to.x, to.y, nodeRadius(node.successor_id) + 4);
          const rtt = node.rtt_samples?.[node.successor_id] ?? null;
          const isHovered = hoveredNodeId === node.node_id || hoveredNodeId === node.successor_id;
          const color = rttColor(rtt, isHovered ? 0.95 : 0.7);
          const opacity = lineVis(hoveredNodeId, node.node_id, node.successor_id, 1, 0.04);
          return (
            <line
              key={`succ-primary-${node.node_id}`}
              x1={from.x}
              y1={from.y}
              x2={end.x}
              y2={end.y}
              stroke={color}
              strokeWidth={isHovered ? 2.5 : 2}
              opacity={opacity}
              markerEnd="url(#arrow-primary)"
              style={{ pointerEvents: 'none' }}
            />
          );
        })}

      {/* ── Layer 3: Predecessor list lines (dashed, violet) ── */}
      {visibleLayers.predecessors &&
        nodes.map((node) => {
          if (!node.predecessor_list || node.predecessor_list.length === 0) return null;
          return node.predecessor_list.map((predId) => {
            if (!nodeIdSet.has(predId) || predId === node.node_id) return null;
            const from = nodePos(node.node_id);
            const to = nodePos(predId);
            if (!from || !to) return null;
            const end = shrinkToward(from.x, from.y, to.x, to.y, nodeRadius(predId) + 3);
            const opacity = lineVis(hoveredNodeId, node.node_id, predId, 0.5, 0.03);
            return (
              <line
                key={`pred-${node.node_id}-${predId}`}
                x1={from.x}
                y1={from.y}
                x2={end.x}
                y2={end.y}
                stroke="#a78bfa"
                strokeWidth={0.8}
                strokeDasharray="4 3"
                opacity={opacity}
                markerEnd="url(#arrow-dashed)"
                style={{ pointerEvents: 'none' }}
              />
            );
          });
        })}

      {/* ── Layer 4: Finger table paths (curved, hover-only) ── */}
      {visibleLayers.fingerTable &&
        hoveredNode &&
        hoveredNode.finger_nodes &&
        (() => {
          const from = nodePos(hoveredNode.node_id);
          if (!from) return null;
          return hoveredNode.finger_nodes.map((fingerId) => {
            if (!nodeIdSet.has(fingerId) || fingerId === hoveredNode.node_id) return null;
            const to = nodePos(fingerId);
            if (!to) return null;
            const end = shrinkToward(from.x, from.y, to.x, to.y, nodeRadius(fingerId) + 3);
            const rtt = hoveredNode.rtt_samples?.[fingerId] ?? null;
            const color = rttColor(rtt, 0.75);
            return (
              <path
                key={`finger-${hoveredNode.node_id}-${fingerId}`}
                d={`M ${from.x} ${from.y} Q ${CX} ${CY} ${end.x} ${end.y}`}
                fill="none"
                stroke={color}
                strokeWidth={1}
                markerEnd="url(#arrow-thin)"
                style={{ pointerEvents: 'none' }}
              />
            );
          });
        })()}
    </>
  );
}
