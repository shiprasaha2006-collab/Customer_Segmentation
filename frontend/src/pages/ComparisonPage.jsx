import React, { useState } from 'react';
import { Trophy, Play, Scale } from 'lucide-react';
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { api } from '../api/client';
import HeatmapTable from '../components/HeatmapTable';
import ChartTooltip from '../components/ChartTooltip';

const COLORS = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#f472b6', '#fb923c', '#2dd4bf', '#818cf8', '#f87171', '#a3e635'];

export default function ComparisonPage({ appState, refreshState, notify }) {
  const cmp = appState?.comparison;
  const [params, setParams] = useState({
    k: cmp?.k || 5,
    linkage: cmp?.hierarchical_params?.linkage || 'ward',
    metric: cmp?.hierarchical_params?.metric || 'euclidean',
    kmeans_init: cmp?.kmeans_params?.init || 'k-means++',
  });
  const [running, setRunning] = useState(false);

  const execute = async () => {
    setRunning(true);
    try {
      await api.compare(params);
      await refreshState(true);
      notify(`Benchmark completed for K=${params.k}`);
    } catch (err) {
      notify(`Error: ${err.message}`);
    } finally {
      setRunning(false);
    }
  };

  if (!cmp) return null;

  const groupScatter = (pts) => {
    const uniq = [...new Set(pts.map((p) => p.cluster))].sort((a, b) => a - b);
    return uniq.map((c) => ({
      cluster: c,
      label: `Cluster ${c}`,
      color: COLORS[c % COLORS.length],
      points: pts.filter((p) => p.cluster === c),
    }));
  };

  const kmGroups = groupScatter(cmp.kmeans_scatter || []);
  const hcGroups = groupScatter(cmp.hierarchical_scatter || []);
  const agr = cmp.agreement_metrics || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Algorithm Comparison Benchmark</h1>
          <p className="mt-1 text-sm text-slate-400">
            Side-by-side K-Means vs Hierarchical evaluation on identical preprocessed features with external agreement indices.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select className="input-field py-2 w-24 text-xs font-mono" value={params.k} onChange={(e) => setParams({ ...params, k: Number(e.target.value) })}>
            {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => <option key={v} value={v}>K = {v}</option>)}
          </select>
          <select className="input-field py-2 w-32 text-xs" value={params.linkage} onChange={(e) => setParams({ ...params, linkage: e.target.value, metric: e.target.value === 'ward' ? 'euclidean' : params.metric })}>
            <option value="ward">Ward</option>
            <option value="complete">Complete</option>
            <option value="average">Average</option>
            <option value="single">Single</option>
          </select>
          <button onClick={execute} disabled={running} className="btn-primary text-xs">
            <Play className="h-3.5 w-3.5" /> {running ? 'Benchmarking...' : 'Run Benchmark'}
          </button>
        </div>
      </div>

      {/* Winner Banner */}
      <div className="rounded-2xl border border-emerald-500/35 bg-gradient-to-r from-emerald-500/15 via-surface-800/80 to-sky-500/10 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-400 shrink-0">
            <Trophy className="h-6 w-6" />
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">Automated Winner Recommendation</div>
            <div className="mt-0.5 text-xl font-bold text-white">{cmp.winner}</div>
            <p className="mt-1 text-xs text-slate-300">{(cmp.reasons || []).join(' • ')}</p>
          </div>
        </div>
        <div className="flex gap-3 text-center">
          <div className="rounded-xl border border-slate-700/80 bg-surface-900/80 px-4 py-2">
            <div className="text-[10px] uppercase text-slate-400">K-Means Pts</div>
            <div className="font-mono text-lg font-bold text-sky-400">{cmp.score_summary?.kmeans ?? 0}</div>
          </div>
          <div className="rounded-xl border border-slate-700/80 bg-surface-900/80 px-4 py-2">
            <div className="text-[10px] uppercase text-slate-400">Hierarch. Pts</div>
            <div className="font-mono text-lg font-bold text-violet-400">{cmp.score_summary?.hierarchical ?? 0}</div>
          </div>
        </div>
      </div>

      {/* External Agreement Indices */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          { label: 'Adjusted Rand Index (ARI)', val: agr.ari, color: 'text-sky-400', sub: 'Chance-corrected similarity' },
          { label: 'Normalized Mutual Info (NMI)', val: agr.nmi, color: 'text-violet-400', sub: 'Shared cluster information' },
          { label: 'V-Measure', val: agr.v_measure, color: 'text-emerald-400', sub: 'Homogeneity & completeness' },
          { label: 'Fowlkes-Mallows (FMI)', val: agr.fowlkes_mallows, color: 'text-amber-400', sub: 'Pairwise geometric mean' },
        ].map((item) => (
          <div key={item.label} className="glass-card p-4">
            <div className="text-[11px] uppercase text-slate-400">{item.label}</div>
            <div className={`mt-1 font-mono text-2xl font-bold ${item.color}`}>{Number(item.val || 0).toFixed(4)}</div>
            <div className="text-[10px] text-slate-500 mt-0.5">{item.sub}</div>
          </div>
        ))}
      </div>

      {/* Internal Validity Table + Contingency Overlap Heatmap */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="glass-card p-5">
          <h2 className="text-base font-semibold text-white mb-1 flex items-center gap-2">
            <Scale className="h-4 w-4 text-sky-400" /> Internal Validity Metrics
          </h2>
          <p className="text-xs text-slate-400 mb-4">Head-to-head cluster quality on identical preprocessed data</p>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase text-slate-500">
                <th className="py-2 pr-2">Metric</th>
                <th className="py-2 pr-2">K-Means</th>
                <th className="py-2 pr-2">Hierarchical</th>
                <th className="py-2">Lead</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {cmp.internal_metrics.map((row) => (
                <tr key={row.metric}>
                  <td className="py-3 pr-2">
                    <div className="font-semibold text-slate-100">{row.metric}</div>
                    <div className="text-[10px] text-slate-500">{row.direction}</div>
                  </td>
                  <td className="py-3 pr-2 font-mono text-sky-300">{row.kmeans !== null ? row.kmeans : '—'}</td>
                  <td className="py-3 pr-2 font-mono text-violet-300">{row.hierarchical !== null ? row.hierarchical : '—'}</td>
                  <td className="py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${row.winner === 'kmeans' ? 'bg-sky-500/15 text-sky-300' : 'bg-violet-500/15 text-violet-300'}`}>
                      {row.winner === 'kmeans' ? 'K-Means' : 'Hierarchical'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="glass-card p-5">
          <h2 className="text-base font-semibold text-white mb-1">Contingency / Overlap Heatmap</h2>
          <p className="text-xs text-slate-400 mb-4">Customer count overlap between K-Means (rows) and Hierarchical (cols)</p>
          <HeatmapTable
            rowLabels={cmp.contingency?.row_labels || []}
            colLabels={cmp.contingency?.col_labels || []}
            matrix={cmp.contingency?.matrix || []}
            mode="contingency"
          />
        </div>
      </div>

      {/* Dual Scatter Plots */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {[
          { title: `K-Means Projection (K=${cmp.k})`, groups: kmGroups, sub: `Init: ${cmp.kmeans_params?.init}` },
          { title: `Hierarchical Projection (${cmp.hierarchical_params?.linkage})`, groups: hcGroups, sub: `Metric: ${cmp.hierarchical_params?.metric}` },
        ].map((panel) => (
          <div key={panel.title} className="glass-card p-5">
            <h2 className="text-base font-semibold text-white">{panel.title}</h2>
            <p className="text-xs text-slate-400 mb-3">PCA 2D projection &bull; {panel.sub}</p>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 8, right: 12, bottom: 8, left: 0 }}>
                  <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
                  <XAxis type="number" dataKey="PC1" name="PC1" tick={{ fill: '#94a3b8', fontSize: 11 }} stroke="#334155" />
                  <YAxis type="number" dataKey="PC2" name="PC2" tick={{ fill: '#94a3b8', fontSize: 11 }} stroke="#334155" />
                  <ZAxis range={[32, 32]} />
                  <Tooltip content={<ChartTooltip />} />
                  {panel.groups.map((g) => (
                    <Scatter key={g.cluster} name={g.label} data={g.points} fill={g.color} fillOpacity={0.82} />
                  ))}
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
