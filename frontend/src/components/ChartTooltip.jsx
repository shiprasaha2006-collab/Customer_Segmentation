import React from 'react';

export default function ChartTooltip({ active, payload, label, formatter }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="rounded-xl border border-slate-700 bg-surface-900/95 px-3 py-2 text-xs shadow-2xl backdrop-blur">
      {label !== undefined && label !== null && (
        <div className="mb-1 font-semibold text-slate-200">{label}</div>
      )}
      <div className="space-y-0.5">
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-400">
              <span className="h-2 w-2 rounded-full" style={{ background: entry.color || entry.payload?.color || '#38bdf8' }} />
              {entry.name}
            </span>
            <span className="font-mono font-semibold text-slate-100">
              {formatter ? formatter(entry.value, entry.name) : entry.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
