import { STATUS_COLORS } from '../../constants';
import { VNODE_DOT_R, vnodePosition } from './RingTopology';
import type { LayerKey } from './RingTopology';
import { ringLookups } from './ringLookups';
import type { VNodeTooltipState } from './RingTooltip';
import type { RingData } from './useRingData';

interface RingVNodesProps {
  data: RingData;
  visibleLayers: Record<LayerKey, boolean>;
  isAdmin: boolean;
  staleCutoff?: Date | null;
  hoveredNodeId: string | null;
  hoveredVnodeId: string | null;
  draggedRef: { current: boolean };
  onNodeSelect: (nodeId: string) => void;
  onVnodeChange: (state: VNodeTooltipState | null) => void;
}

/**
Layers 5 and 6 of the ring (admin only): the spoke from each anchor to its vnodes, and the vnode dots.
*/
export function RingVNodes({
  data,
  visibleLayers,
  isAdmin,
  staleCutoff,
  hoveredNodeId,
  hoveredVnodeId,
  draggedRef,
  onNodeSelect,
  onVnodeChange,
}: RingVNodesProps) {
  const { logicalVNodeIdSet, vnodeEntries } = data;
  const { nodePos } = ringLookups(data);

  return (
    <>
      {/* ── Layer 5: VNode spoke lines ── */}
      {isAdmin &&
        visibleLayers.vnodes &&
        vnodeEntries.map(({ vnodeId, anchor }) => {
          const from = nodePos(anchor.node_id);
          if (!from) return null;
          const to = vnodePosition(vnodeId);
          const isVnodeHovered = hoveredVnodeId === vnodeId || hoveredNodeId === vnodeId;
          const isAnchorHovered = hoveredNodeId === anchor.node_id;
          const isStaleSpoke = staleCutoff != null && anchor.last_seen !== null && new Date(anchor.last_seen) < staleCutoff;
          const spokeStatus = isStaleSpoke ? 'STALE' : (anchor.status ?? 'UNKNOWN');
          const color = STATUS_COLORS[spokeStatus] ?? STATUS_COLORS['UNKNOWN'];
          const opacity = hoveredNodeId || hoveredVnodeId ? (isAnchorHovered || isVnodeHovered ? 0.6 : 0.06) : 0.3;
          return (
            <line
              key={`vnode-spoke-${vnodeId}`}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              stroke={color}
              strokeWidth={0.7}
              strokeDasharray="3 3"
              opacity={opacity}
              style={{ pointerEvents: 'none' }}
            />
          );
        })}

      {/* ── Layer 6: VNode dots ── */}
      {isAdmin &&
        visibleLayers.vnodes &&
        vnodeEntries.map(({ vnodeId, index, anchor }) => {
          if (logicalVNodeIdSet.has(vnodeId)) return null;
          const { x, y } = vnodePosition(vnodeId);
          const isStale = staleCutoff != null && anchor.last_seen !== null && new Date(anchor.last_seen) < staleCutoff;
          const displayStatus = isStale ? 'STALE' : (anchor.status ?? 'UNKNOWN');
          const color = STATUS_COLORS[displayStatus] ?? STATUS_COLORS['UNKNOWN'];
          const isHovered = hoveredVnodeId === vnodeId;
          const isAnchorHovered = hoveredNodeId === anchor.node_id;
          const fillOpacity = hoveredNodeId || hoveredVnodeId ? (isHovered || isAnchorHovered ? 1 : 0.2) : 0.55;
          return (
            <g key={`vnode-dot-${vnodeId}`}>
              <circle
                cx={x}
                cy={y}
                r={VNODE_DOT_R}
                fill={color}
                fillOpacity={fillOpacity}
                stroke={isHovered ? '#ffffff' : '#101319'}
                strokeWidth={isHovered ? 1.5 : 1}
                strokeOpacity={fillOpacity}
                style={{ cursor: 'pointer' }}
                onMouseDown={(e) => e.stopPropagation()}
                onMouseEnter={() => onVnodeChange({ vnodeId, vnodeIndex: index, anchor })}
                onMouseLeave={() => onVnodeChange(null)}
                onClick={() => {
                  if (!draggedRef.current) onNodeSelect(anchor.node_id);
                }}
              />
            </g>
          );
        })}
    </>
  );
}
