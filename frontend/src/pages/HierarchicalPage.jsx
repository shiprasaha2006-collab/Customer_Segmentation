import React, { useEffect, useState } from 'react';
import { Play, Image as ImageIcon, Info } from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ScatterChart,
  Scatter,
  ZAxis,
  ReferenceLine,
} from 'recharts';
import { api } from '../api/client';
import DendrogramSvg from '../components/DendrogramSvg';
import ChartTooltip from '../components/ChartTooltip';

export default function HierarchicalPage({ appState, refreshState, notify }) {
  const hc = appState?.hierarchical;
  const [params, setParams] = useState({
    k: hc?.k || 5,
    linkage: hc?.params?.linkage || 'ward',
    metric: hc?.params?.metric || 'euclidean',
  });
  const [running, setRunning] = useState(false);
  const [dendroMode, setDendroMode] = useState('svg');
  const [imgBust, setImgBust] = useState(Date.now());
  const [xAxis, setXAxis] = useState('Annual Income (k$)');
  const [yAxis, setYAxis] = useState('Spending Score (1-100)');

  useEffect(() => {
    if (hc?.available_axes?.length) {
      if (!hc.available_axes.includes(xAxis)) setXAxis(hc.available_axes[0]);
      if (!hc.available_axes.includes(yAxis)) setYAxis(hc.available_axes[1] || hc.available_axes[0]);
    }
  }, [hc?.available_axes?.join(',')]);

  const execute = async () => {
    setRunning(true);
    try {
      const res = await api.runHierarchical(params);
      setParams((p) => ({ ...p, metric: res.params.metric }));
      setImgBust(Date.now());
      await refreshState(true);
      notify(`Hierarchical clustering updated (${res.params.linkage}, K=${res.k})`);
    } catch (err) {
      notify(`Error: ${err.message}`);
    } finally {
      setRunning(false);
    }
  };

  if (!hc) return null;

  const clusterGroups = hc.distribution.map((d) => ({
    ...d,
    points: hc.scatter_points.filter((p) => p.cluster === d.cluster),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Hierarchical Agglomerative Clustering</h1>
          <p className="mt-1 text-sm text-slate-400">
            Explore linkage strategies, Cophenetic correlation, interactive SVG dendrogram with synced cut-line, and merge distance scree analysis.
          </p>
        </div>
        <button onClick={execute} disabled={running} className="btn-primary text-xs">
          <Play className="h-3.5 w-3.5" /> {running ? 'Computing Tree...' : 'Run Hierarchical'}
        </button>
      </div>

      {/* Controls */}
      <div className="glass-card p-5 grid grid-cols-1 gap-4 md:grid-cols-3 items-end">
        <div>
          <div className="flex justify-between text-xs mb-1.5">
            <span className="uppercase tracking-wider text-slate-400 font-medium">Cut Clusters (K)</span>
            <span className="font-mono font-bold text-pink-400 text-sm">{params.k}</span>
          </div>
          <input type="range" min={2} max={10} value={params.k} onChange={(e) => setParams({ ...params, k: Number(e.target.value) })} className="w-full accent-pink-400" />
        </div>
        <div>
          <label className="label-text">Linkage Criterion</label>
          <select
            className="input-field text-xs"
            value={params.linkage}
            onChange={(e) => {
              const nextLink = e.target.value;
              setParams((p) => ({
                ...p,
                linkage: nextLink,
                metric: nextLink === 'ward' ? 'euclidean' : p.metric,
              }));
            }}
          >
            <option value="ward">Ward (Minimum Variance)</option>
            <option value="complete">Complete (Maximum Distance)</option>
            <option value="average">Average (UPGMA)</option>
            <option value="single">Single (Nearest Neighbor)</option>
          </select>
        </div>
        <div>
          <label className="label-text">Distance Metric</label>
          <select
            className="input-field text-xs"
            value={params.metric}
            disabled={params.linkage === 'ward'}
            onChange={(e) => setParams({ ...params, metric: e.target.value })}
          >
            <option value="euclidean">Euclidean</option>
            <option value="manhattan">Manhattan (Cityblock)</option>
            <option value="cosine">Cosine</option>
          </select>
        </div>
      </div>

      {params.linkage === 'ward' && (
        <div className="flex items-center gap-2 rounded-xl border border-sky-500/25 bg-sky-500/10 px-4 py-2.5 text-xs text-sky-200">
          <Info className="h-4 w-4 shrink-0" />
          Ward linkage minimizes within-cluster variance and mathematically requires Euclidean distance.
        </div>
      )}

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="glass-card p-4">
          <div className="text-[11px] uppercase text-slate-400">Cophenetic Corr. (r)</div>
          <div className="mt-1 font-mono text-xl font-bold text-pink-400">{hc.metrics.cophenetic_correlation.toFixed(4)}</div>
          <div className="text-[10px] text-slate-500">Tree faithfulness (closer to 1.0)</div>
        </div>
        <div className="glass-card p-4">
          <div className="text-[11px] uppercase text-slate-400">Silhouette Score</div>
          <div className="mt-1 font-mono text-xl font-bold text-emerald-400">{hc.metrics.silhouette.toFixed(4)}</div>
        </div>
        <div className="glass-card p-4">
          <div className="text-[11px] uppercase text-slate-400">Davies-Bouldin</div>
          <div className="mt-1 font-mono text-xl font-bold text-sky-400">{hc.metrics.davies_bouldin.toFixed(4)}</div>
        </div>
        <div className="glass-card p-4">
          <div className="text-[11px] uppercase text-slate-400">Calinski-Harabasz</div>
          <div className="mt-1 font-mono text-xl font-bold text-violet-400">{hc.metrics.calinski_harabasz.toFixed(1)}</div>
        </div>
      </div>

      {/* Dendrogram Card with Interactive SVG / Matplotlib Toggle */}
      <div className="glass-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">Truncated Hierarchical Dendrogram</h2>
            <p className="text-xs text-slate-400">
              Hover over merge nodes to inspect heights; dashed pink line reflects active cut K={hc.k} (Height {hc.dendrogram.cut_height.toFixed(2)})
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-slate-800 bg-surface-900 p-1 text-xs">
            <button onClick={() => setDendroMode('svg')} className={`rounded-lg px-3 py-1 font-medium ${dendroMode === 'svg' ? 'bg-pink-500 text-slate-950' : 'text-slate-400'}`}>
              Interactive SVG
            </button>
            <button onClick={() => setDendroMode('mpl')} className={`rounded-lg px-3 py-1 font-medium inline-flex items-center gap-1 ${dendroMode === 'mpl' ? 'bg-pink-500 text-slate-950' : 'text-slate-400'}`}>
              <ImageIcon className="h-3 w-3" /> SciPy PNG
            </button>
          </div>
        </div>
        {dendroMode === 'svg' ? (
          <DendrogramSvg dendrogram={hc.dendrogram} k={hc.k} />
        ) : (
          <img src={api.chartUrl('dendrogram', imgBust)} alt="SciPy Dendrogram" className="w-full rounded-xl" />
        )}
      </div>

      {/* Merge Scree + K-Sweep */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="glass-card p-5">
          <h2 className="text-base font-semibold text-white">Merge Distance Scree Plot</h2>
          <p className="text-xs text-slate-400 mb-3">Largest distance jumps indicate natural cluster cutoffs</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={hc.merge_scree}>
                <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
                <XAxis dataKey="n_clusters" tick={{ fill: '#94a3b8', fontSize: 11 }} stroke="#334155" />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} stroke="#334155" />
                <Tooltip content={<ChartTooltip />} />
                <ReferenceLine x={hc.k} stroke="#f472b6" strokeDasharray="4 4" label={{ value: `K=${hc.k}`, fill: '#f472b6', fontSize: 10 }} />
                <Line type="monotone" dataKey="distance" name="Merge Distance" stroke="#f472b6" strokeWidth={2.5} dot={{ r: 4, fill: '#f472b6' }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card p-5">
          <h2 className="text-base font-semibold text-white">Hierarchical K-Sweep (Silhouette)</h2>
          <p className="text-xs text-slate-400 mb-3">Best cut suggestion: K = {hc.optimal_k_silhouette}</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={hc.sweep}>
                <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
                <XAxis dataKey="k" tick={{ fill: '#94a3b8', fontSize: 11 }} stroke="#334155" />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} stroke="#334155" />
                <Tooltip content={<ChartTooltip />} />
                <ReferenceLine x={hc.k} stroke="#34d399" strokeDasharray="4 4" />
                <Line type="monotone" dataKey="silhouette" name="Silhouette" stroke="#34d399" strokeWidth={2.5} dot={{ r: 4, fill: '#34d399' }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Scatter View */}
      <div className="glass-card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">Hierarchical Cluster Scatter</h2>
            <p className="text-xs text-slate-400">Inspect resulting agglomerative partitions across any pair of axes</p>
          </div>
          <div className="flex gap-2">
            <select className="input-field py-1.5 text-xs w-40" value={xAxis} onChange={(e) => setXAxis(e.target.value)}>
              {hc.available_axes.map((a) => <option key={a} value={a}>X: {a}</option>)}
            </select>
            <select className="input-field py-1.5 text-xs w-40" value={yAxis} onChange={(e) => setYAxis(e.target.value)}>
              {hc.available_axes.map((a) => <option key={a} value={a}>Y: {a}</option>)}
            </select>
          </div>
        </div>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 10, right: 16, bottom: 10, left: 0 }}>
              <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
              <XAxis type="number" dataKey={xAxis} name={xAxis} tick={{ fill: '#94a3b8', fontSize: 11 }} stroke="#334155" />
              <YAxis type="number" dataKey={yAxis} name={yAxis} tick={{ fill: '#94a3b8', fontSize: 11 }} stroke="#334155" />
              <ZAxis range={[38, 38]} />
              <Tooltip content={<ChartTooltip />} />
              {clusterGroups.map((g) => (
                <Scatter key={g.cluster} name={g.label} data={g.points} fill={g.color} fillOpacity={0.82} />
              ))}
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
