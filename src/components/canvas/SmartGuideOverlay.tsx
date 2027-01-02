import React from 'react';
import { useViewportStore } from '@xyflow/react';
import type { SmartGuideLine } from '../../utils/smartGuides';

export const SmartGuideOverlay: React.FC<{ guides: SmartGuideLine[] }> = ({
  guides,
}) => {
  const [tx, ty, zoom] = useViewportStore((s) => s.transform);
  if (guides.length === 0) return null;

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[18] h-full w-full overflow-visible"
    >
      {guides.map((g, idx) => {
        if (g.orientation === 'vertical') {
          const x = g.pos * zoom + tx;
          const y1 = g.from * zoom + ty;
          const y2 = g.to * zoom + ty;
          return (
            <g key={`v_${idx}_${g.pos}`}>
              <line
                x1={x}
                y1={y1}
                x2={x}
                y2={y2}
                stroke="#f43f5e"
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
              <circle cx={x} cy={y1} r={2.5} fill="#f43f5e" />
              <circle cx={x} cy={y2} r={2.5} fill="#f43f5e" />
            </g>
          );
        }
        const y = g.pos * zoom + ty;
        const x1 = g.from * zoom + tx;
        const x2 = g.to * zoom + tx;
        return (
          <g key={`h_${idx}_${g.pos}`}>
            <line
              x1={x1}
              y1={y}
              x2={x2}
              y2={y}
              stroke="#f43f5e"
              strokeWidth={1.5}
              strokeDasharray="4 3"
            />
            <circle cx={x1} cy={y} r={2.5} fill="#f43f5e" />
            <circle cx={x2} cy={y} r={2.5} fill="#f43f5e" />
          </g>
        );
      })}
    </svg>
  );
};
