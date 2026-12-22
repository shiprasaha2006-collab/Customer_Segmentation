import React from 'react';

function cellColor(val, mode, maxAbs) {
  if (mode === 'correlation') {
    const t = Math.max(-1, Math.min(1, val));
    if (t >= 0) {
      const a = 0.12 + t * 0.68;
      return `rgba(56, 189, 248, ${a.toFixed(2)})`;
    }
    const a = 0.12 + Math.abs(t) * 0.68;
    return `rgba(244, 114, 182, ${a.toFixed(2)})`;
  }
  const ratio = maxAbs > 0 ? val / maxAbs : 0;
  const a = 0.06 + ratio * 0.78;
  return `rgba(167, 139, 250, ${a.toFixed(2)})`;
}

export default function HeatmapTable({ rowLabels, colLabels, matrix, mode = 'correlation' }) {
  if (!matrix || !matrix.length) return null;
  const flat = matrix.flat();
  const maxAbs = Math.max(...flat.map((v) => Math.abs(Number(v) || 0)), 1);

  const shorten = (s) =>
    String(s)
      .replace(' (1-100)', '')
      .replace(' (k$)', '')
      .replace(' ($)', '')
      .replace(' (Days)', '')
      .replace(' (Months)', '')
      .slice(0, 14);

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-1 text-center text-xs">
        <thead>
          <tr>
            <th className="p-1.5 text-left text-[11px] font-medium text-slate-500"></th>
            {colLabels.map((lbl, i) => (
              <th key={i} className="p-1.5 font-mono text-[10px] font-medium text-slate-400" title={lbl}>
                {shorten(lbl)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {matrix.map((row, ri) => (
            <tr key={ri}>
              <td className="whitespace-nowrap pr-2 text-left font-mono text-[11px] font-medium text-slate-300" title={rowLabels[ri]}>
                {shorten(rowLabels[ri])}
              </td>
              {row.map((val, ci) => (
                <td
                  key={ci}
                  className="rounded-lg px-2 py-2 font-mono text-[11px] font-semibold text-white transition hover:ring-1 hover:ring-white/40"
                  style={{ backgroundColor: cellColor(Number(val) || 0, mode, maxAbs) }}
                  title={`${rowLabels[ri]} vs ${colLabels[ci]}: ${val}`}
                >
                  {mode === 'correlation' ? Number(val).toFixed(2) : val}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
