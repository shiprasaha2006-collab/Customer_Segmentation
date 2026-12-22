import React, { useState } from 'react';

export default function DendrogramSvg({ dendrogram, k }) {
  const [hovered, setHovered] = useState(null);

  if (!dendrogram || !dendrogram.links || !dendrogram.links.length) {
    return <div className="flex h-72 items-center justify-center text-sm text-slate-500">No dendrogram data available.</div>;
  }

  const width = 920;
  const height = 380;
  const pad = { top: 24, right: 32, bottom: 52, left: 56 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;

  const mapX = (x) => pad.left + (x / Math.max(dendrogram.max_x, 1)) * innerW;
  const mapY = (y) => pad.top + innerH - (y / Math.max(dendrogram.max_y, 0.001)) * innerH;
  const cutY = mapY(dendrogram.cut_height);

  // Y-axis ticks
  const ticks = 5;
  const yTicks = Array.from({ length: ticks + 1 }, (_, i) => (dendrogram.max_y / ticks) * i);

  return (
    <div className="relative w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[680px] select-none">
        {/* Horizontal gridlines & Y labels */}
        {yTicks.map((t, i) => {
          const ty = mapY(t);
          return (
            <g key={i}>
              <line x1={pad.left} x2={width - pad.right} y1={ty} y2={ty} stroke="#1e293b" strokeDasharray="3 4" />
              <text x={pad.left - 8} y={ty + 4} textAnchor="end" fill="#64748b" fontSize="10" fontFamily="JetBrains Mono, monospace">
                {t.toFixed(1)}
              </text>
            </g>
          );
        })}

        {/* Branch links */}
        {dendrogram.links.map((link) => {
          const [x0, x1, x2, x3] = link.xs.map(mapX);
          const [y0, y1, y2, y3] = link.ys.map(mapY);
          const path = `M ${x0} ${y0} L ${x1} ${y1} L ${x2} ${y2} L ${x3} ${y3}`;
          const isHot = hovered?.id === link.id;
          return (
            <g key={link.id}>
              <path
                d={path}
                fill="none"
                stroke={isHot ? '#f8fafc' : link.color}
                strokeWidth={isHot ? 3 : 1.9}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="transition-colors duration-150"
              />
              <circle
                cx={(x1 + x2) / 2}
                cy={y1}
                r={isHot ? 6 : 3.5}
                fill={isHot ? '#f472b6' : link.color}
                stroke="#0b1120"
                strokeWidth="1.2"
                className="cursor-pointer transition-all"
                onMouseEnter={() => setHovered({ ...link, cx: (x1 + x2) / 2, cy: y1 })}
                onMouseLeave={() => setHovered(null)}
              />
            </g>
          );
        })}

        {/* Synced Cut Line */}
        <line
          x1={pad.left}
          x2={width - pad.right}
          y1={cutY}
          y2={cutY}
          stroke="#f472b6"
          strokeWidth="2"
          strokeDasharray="6 5"
        />
        <rect x={width - pad.right - 138} y={Math.max(pad.top, cutY - 22)} width="134" height="18" rx="6" fill="#831843" fillOpacity="0.9" stroke="#f472b6" strokeWidth="0.8" />
        <text x={width - pad.right - 71} y={Math.max(pad.top + 12, cutY - 9.5)} textAnchor="middle" fill="#fbcfe8" fontSize="10" fontWeight="600">
          Cut = {dendrogram.cut_height.toFixed(2)} (K={k})
        </text>

        {/* Leaf labels */}
        {dendrogram.leaves.map((leaf, i) => {
          const lx = mapX(leaf.x);
          const ly = pad.top + innerH + 14;
          return (
            <text
              key={i}
              x={lx}
              y={ly}
              fill={leaf.color}
              fontSize="9"
              fontFamily="JetBrains Mono, monospace"
              textAnchor="end"
              transform={`rotate(-48 ${lx} ${ly})`}
            >
              {leaf.label}
            </text>
          );
        })}

        {/* Y axis title */}
        <text
          x={16}
          y={pad.top + innerH / 2}
          fill="#94a3b8"
          fontSize="11"
          textAnchor="middle"
          transform={`rotate(-90 16 ${pad.top + innerH / 2})`}
        >
          Merge Distance
        </text>
      </svg>

      {hovered && (
        <div
          className="pointer-events-none absolute top-3 right-4 rounded-xl border border-slate-700 bg-surface-900/95 px-3 py-2 text-xs shadow-2xl"
        >
          <div className="font-semibold text-white">Merge Node #{hovered.id + 1}</div>
          <div className="mt-0.5 text-slate-300">
            Height: <span className="font-mono text-pink-400">{hovered.merge_height.toFixed(3)}</span>
          </div>
          <div className="text-[11px] text-slate-400">
            Status: {hovered.above_cut ? 'Above cut threshold' : 'Merged inside cluster'}
          </div>
        </div>
      )}
    </div>
  );
}
