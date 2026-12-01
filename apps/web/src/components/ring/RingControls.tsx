import type React from 'react';
import type { LayerKey } from './RingTopology';

interface RingControlsProps {
  zoom: number;
  isAdmin: boolean;
  visibleLayers: Record<LayerKey, boolean>;
  onToggleLayer: (key: LayerKey) => void;
  onZoomBy: (factor: number) => void;
  onResetViewport: () => void;
}

/**
The zoom controls and the layer toggles with the RTT colour legend.
*/
export function RingControls({ zoom, isAdmin, visibleLayers, onToggleLayer, onZoomBy, onResetViewport }: RingControlsProps) {
  return (
    <>
      {/* Zoom controls */}
      <div className="flex items-center gap-1.5 px-2 mt-1 mb-0.5 text-xs text-gray-500">
        <span>Zoom</span>
        <button
          onClick={() => onZoomBy(1.25)}
          className="w-5 h-5 rounded bg-gray-700 hover:bg-gray-600 text-gray-200 font-bold leading-none flex items-center justify-center"
        >
          +
        </button>
        <button
          onClick={() => onZoomBy(1 / 1.25)}
          className="w-5 h-5 rounded bg-gray-700 hover:bg-gray-600 text-gray-200 font-bold leading-none flex items-center justify-center"
        >
          −
        </button>
        <span className="w-8 text-center tabular-nums">{zoom === 1 ? '1×' : `${zoom.toFixed(1)}×`}</span>
        {zoom !== 1 && (
          <button onClick={onResetViewport} className="px-1.5 h-5 rounded bg-gray-700 hover:bg-gray-600 text-gray-400 leading-none">
            reset
          </button>
        )}
        <span className="text-gray-700 ml-1">· scroll to zoom · drag to pan</span>
      </div>

      {/* Legend / layer toggles */}
      <div className="flex flex-wrap gap-x-4 gap-y-1 px-2 text-xs text-gray-500">
        {(
          [
            {
              key: 'primarySuccessor',
              label: 'Primary successor',
              icon: (
                <svg width="24" height="8">
                  <line x1="2" y1="4" x2="22" y2="4" stroke="rgba(99,102,241,0.7)" strokeWidth="2" />
                </svg>
              ),
            },
            {
              key: 'backupSuccessors',
              label: 'Backup successors',
              icon: (
                <svg width="24" height="8">
                  <line x1="2" y1="4" x2="22" y2="4" stroke="rgba(99,102,241,0.5)" strokeWidth="0.8" />
                </svg>
              ),
            },
            {
              key: 'predecessors',
              label: 'Predecessors',
              icon: (
                <svg width="24" height="8">
                  <line x1="2" y1="4" x2="22" y2="4" stroke="#a78bfa" strokeWidth="0.8" strokeDasharray="4 3" />
                </svg>
              ),
            },
            {
              key: 'fingerTable',
              label: 'Finger table (hover)',
              icon: (
                <svg width="24" height="8">
                  <path d="M2,6 Q12,1 22,4" fill="none" stroke="rgba(99,102,241,0.7)" strokeWidth="1" />
                </svg>
              ),
            },
            {
              key: 'vnodes',
              label: 'VNodes',
              icon: (
                <svg width="30" height="8">
                  <circle cx="4" cy="4" r="3" fill="#6366f1" fillOpacity="0.55" stroke="#101319" strokeWidth="1" />
                  <line x1="4" y1="4" x2="26" y2="4" stroke="#6366f1" strokeWidth="0.7" strokeDasharray="3 3" strokeOpacity="0.5" />
                  <circle cx="26" cy="4" r="5" fill="#22c55e" stroke="#101319" strokeWidth="1.5" />
                </svg>
              ),
            },
          ] as { key: LayerKey; label: string; icon: React.ReactNode }[]
        )
          .filter(({ key }) => key !== 'vnodes' || isAdmin)
          .map(({ key, label, icon }) => (
            <label
              key={key}
              className={`flex items-center gap-1 cursor-pointer transition-opacity ${visibleLayers[key] ? '' : 'opacity-35'}`}
            >
              <input
                type="checkbox"
                checked={visibleLayers[key]}
                onChange={() => onToggleLayer(key)}
                className="accent-indigo-500 cursor-pointer"
              />
              {icon}
              {label}
            </label>
          ))}
        <span className="flex items-center gap-1">
          <svg width="36" height="8">
            <line x1="0" y1="4" x2="8" y2="4" stroke="#22c55e" strokeWidth="2" />
            <line x1="10" y1="4" x2="18" y2="4" stroke="#eab308" strokeWidth="2" />
            <line x1="20" y1="4" x2="28" y2="4" stroke="#f97316" strokeWidth="2" />
            <line x1="30" y1="4" x2="36" y2="4" stroke="#ef4444" strokeWidth="2" />
          </svg>
          RTT &lt;20 / &lt;100 / &lt;300 / 300+ms
        </span>
      </div>
    </>
  );
}
