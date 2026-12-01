import React from 'react';
import type { TrackerNodeRecord } from '../../types';
import { CX, CY, RING_R } from './RingTopology';
import type { LayerKey, Viewport } from './RingTopology';
import { RingControls } from './RingControls';
import { RingLinks } from './RingLinks';
import { RingNodeDots } from './RingNodeDots';
import { RingVNodes } from './RingVNodes';
import type { VNodeTooltipState } from './RingTooltip';
import type { RingData } from './useRingData';

export interface RingCanvasProps {
  nodes: TrackerNodeRecord[];
  selectedNodeId: string | null;
  onNodeSelect: (nodeId: string) => void;
  isAdmin: boolean;
  staleCutoff?: Date | null;
  data: RingData;
  viewport: Viewport;
  svgRef: React.RefObject<SVGSVGElement | null>;
  isDragging: boolean;
  draggedRef: { current: boolean };
  onMouseDown: (e: React.MouseEvent<SVGSVGElement>) => void;
  onMouseMove: (e: React.MouseEvent<SVGSVGElement>) => void;
  onMouseUp: () => void;
  onMouseLeave: () => void;
  hoveredNodeId: string | null;
  hoveredVnodeId: string | null;
  onNodeEnter: (node: TrackerNodeRecord) => void;
  onNodeLeave: () => void;
  onVnodeChange: (state: VNodeTooltipState | null) => void;
  visibleLayers: Record<LayerKey, boolean>;
  onToggleLayer: (key: LayerKey) => void;
  onZoomBy: (factor: number) => void;
  onResetViewport: () => void;
}

/**
SVG ring plot plus zoom controls and layer toggles (no tooltip state).
*/
export function RingCanvas({
  nodes,
  selectedNodeId,
  onNodeSelect,
  isAdmin,
  staleCutoff,
  data,
  viewport,
  svgRef,
  isDragging,
  draggedRef,
  onMouseDown,
  onMouseMove,
  onMouseUp,
  onMouseLeave,
  hoveredNodeId,
  hoveredVnodeId,
  onNodeEnter,
  onNodeLeave,
  onVnodeChange,
  visibleLayers,
  onToggleLayer,
  onZoomBy,
  onResetViewport,
}: RingCanvasProps) {
  const { zoom, panX, panY } = viewport;

  return (
    <>
      <svg
        ref={svgRef}
        viewBox="0 0 600 600"
        className="w-full"
        style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={onMouseLeave}
      >
        <defs>
          {/* context-stroke: arrowhead inherits the line's stroke color */}
          <marker id="arrow-primary" markerWidth="10" markerHeight="8" refX="8" refY="3" orient="auto" markerUnits="userSpaceOnUse">
            <path d="M0,0 L0,6 L9,3 Z" fill="context-stroke" />
          </marker>
          <marker id="arrow-thin" markerWidth="8" markerHeight="7" refX="7" refY="2.5" orient="auto" markerUnits="userSpaceOnUse">
            <path d="M0,0 L0,5 L7,2.5 Z" fill="context-stroke" />
          </marker>
          <marker id="arrow-dashed" markerWidth="8" markerHeight="7" refX="7" refY="2.5" orient="auto" markerUnits="userSpaceOnUse">
            <path d="M0,0 L0,5 L7,2.5 Z" fill="context-stroke" />
          </marker>
        </defs>

        <g transform={`translate(${panX}, ${panY}) scale(${zoom})`}>
          {/* Ring */}
          <circle cx={CX} cy={CY} r={RING_R} fill="none" stroke="#374151" strokeWidth={1.5} />

          {/* Cardinal tick marks */}
          {[0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].map((a, i) => (
            <line
              key={i}
              x1={CX + (RING_R - 7) * Math.cos(a - Math.PI / 2)}
              y1={CY + (RING_R - 7) * Math.sin(a - Math.PI / 2)}
              x2={CX + (RING_R + 7) * Math.cos(a - Math.PI / 2)}
              y2={CY + (RING_R + 7) * Math.sin(a - Math.PI / 2)}
              stroke="#4b5563"
              strokeWidth={1.5}
            />
          ))}

          {/* ID=0 label at top */}
          <text x={CX} y={CY - RING_R - 14} textAnchor="middle" fontSize={10} fill="#4b5563">
            0x0000…
          </text>

          <RingLinks nodes={nodes} data={data} visibleLayers={visibleLayers} hoveredNodeId={hoveredNodeId} />
          <RingVNodes
            data={data}
            visibleLayers={visibleLayers}
            isAdmin={isAdmin}
            staleCutoff={staleCutoff}
            hoveredNodeId={hoveredNodeId}
            hoveredVnodeId={hoveredVnodeId}
            draggedRef={draggedRef}
            onNodeSelect={onNodeSelect}
            onVnodeChange={onVnodeChange}
          />
          <RingNodeDots
            nodes={nodes}
            selectedNodeId={selectedNodeId}
            staleCutoff={staleCutoff}
            draggedRef={draggedRef}
            onNodeSelect={onNodeSelect}
            onNodeEnter={onNodeEnter}
            onNodeLeave={onNodeLeave}
          />
        </g>
      </svg>

      <RingControls
        zoom={zoom}
        isAdmin={isAdmin}
        visibleLayers={visibleLayers}
        onToggleLayer={onToggleLayer}
        onZoomBy={onZoomBy}
        onResetViewport={onResetViewport}
      />
    </>
  );
}
