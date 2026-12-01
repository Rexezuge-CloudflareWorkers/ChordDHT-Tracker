import type { TrackerNodeRecord } from '../../types';
import { STATUS_COLORS } from '../../constants';
import { nodeIdToAngle, truncateNodeId } from '../../utils';
import { CX, CY, DOT_R, RING_R, VNODE_DOT_R, avgRTT, rttColor } from './RingTopology';

interface RingNodeDotsProps {
  nodes: TrackerNodeRecord[];
  selectedNodeId: string | null;
  staleCutoff?: Date | null;
  draggedRef: { current: boolean };
  onNodeSelect: (nodeId: string) => void;
  onNodeEnter: (node: TrackerNodeRecord) => void;
  onNodeLeave: () => void;
}

/**
The node dots on the ring, with the RTT glow, the selection ring and the id labels for small rings.
*/
export function RingNodeDots({
  nodes,
  selectedNodeId,
  staleCutoff,
  draggedRef,
  onNodeSelect,
  onNodeEnter,
  onNodeLeave,
}: RingNodeDotsProps) {
  return (
    <>
      {/* ── Node dots (including RTT glow ring) ── */}
      {nodes.map((node) => {
        const angle = nodeIdToAngle(node.node_id);
        const x = CX + RING_R * Math.cos(angle);
        const y = CY + RING_R * Math.sin(angle);
        const isStale = staleCutoff != null && node.last_seen !== null && new Date(node.last_seen) < staleCutoff;
        const displayStatus = isStale ? 'STALE' : (node.status ?? 'UNKNOWN');
        const color = node.status === null ? '#ffffff' : (STATUS_COLORS[displayStatus] ?? STATUS_COLORS['UNKNOWN']);
        const isSelected = selectedNodeId === node.node_id;
        const avg = avgRTT(node.rtt_samples);
        const dotR = node.is_vnode ? VNODE_DOT_R : DOT_R;

        return (
          <g key={node.node_id}>
            {/* RTT outer glow ring */}
            {avg !== null && (
              <circle
                cx={x}
                cy={y}
                r={dotR + 5}
                fill="none"
                stroke={rttColor(avg)}
                strokeWidth={2}
                opacity={0.35}
                style={{ pointerEvents: 'none' }}
              />
            )}
            {isSelected && (
              <circle
                cx={x}
                cy={y}
                r={dotR + (avg === null ? 5 : 10)}
                fill="none"
                stroke="#6366f1"
                strokeWidth={2}
                opacity={0.5}
                style={{ pointerEvents: 'none' }}
              />
            )}
            <circle
              cx={x}
              cy={y}
              r={dotR}
              fill={color}
              stroke={isSelected ? '#ffffff' : '#101319'}
              strokeWidth={isSelected ? 2.5 : node.is_vnode ? 1.5 : 2}
              fillOpacity={node.is_vnode ? 0.72 : 1}
              style={{ cursor: 'pointer' }}
              onMouseDown={(e) => e.stopPropagation()}
              onMouseEnter={() => onNodeEnter(node)}
              onMouseLeave={onNodeLeave}
              onClick={() => {
                if (!draggedRef.current) onNodeSelect(node.node_id);
              }}
            />
            {nodes.length <= 24 && !node.is_vnode && (
              <text
                x={x + (x > CX ? DOT_R + 4 : -(DOT_R + 4))}
                y={y + 4}
                fontSize={9}
                fill="#9ca3af"
                textAnchor={x > CX ? 'start' : 'end'}
                style={{ pointerEvents: 'none' }}
              >
                {truncateNodeId(node.node_id)}
              </text>
            )}
          </g>
        );
      })}
    </>
  );
}
