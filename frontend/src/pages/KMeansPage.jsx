import React, { useEffect, useState } from 'react';
import { Play, Sparkles, Image as ImageIcon } from 'lucide-react';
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
  BarChart,
  Bar,
  Cell,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Legend,
  ReferenceLine,
} from 'recharts';
import { api } from '../api/client';
import ChartTooltip from '../components/ChartTooltip';

const COLORS = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#f472b6', '#fb923c', '#2dd4bf', '#818cf8', '#f87171', '#a3e635'];

export default function KMeansPage({ appState, refreshState, notify }) {
  const km = appState?.kmeans;
  const [params, setParams] = useState({
    k: km?.k || 5,
    init: km?.params?.init || 'k-means++',
    n_init: km?.params?.n_init || 15,
    max_iter: km?.params?.max_iter || 300,
    random_state: km?.params?.random_state ?? 42,
  });
  const [running, setRunning] = useState(false);
  const [xAxis, setXAxis] = useState('Annual Income (k$)');
  const [yAxis, setYAxis] = useState('Spending Score (1-100)');
  const [centroidMode, setCentroidMode] = useState('original');
  const [showMpl, setShowMpl] = useState(false);
  const [imgBust, setImgBust] = useState(Date.now());

  useEffect(() => {
    if (km?.available_axes?.length) {
      if (!km.available_axes.includes(xAxis)) setXAxis(km.available_axes[0]);
      if (!km.available_axes.includes(yAxis)) setYAxis(km.available_axes[1] || km.available_axes[0]);
    }
  }, [km?.available_axes?.join(',')]);

  const execute = async (autoK = false) => {
    setRunning(true);
    try {
      const res = await api.runKMeans({ ...params, auto_k: autoK });
      setParams((p) => ({ ...p, k: res.k }));
      setImgBust(Date.now());
      await refreshState(true);
      notify(autoK ? `Auto-Optimal K selected K=${res.k} (Silhouette ${res.metrics.silhouette.toFixed(3)})` : `K-Means updated (K=${res.k})`);
    } catch (err) {
      notify(`Error: ${err.message}`);
    } finally {
      setRunning(false);
    }
  };

  if (!km) return null;

  const clusterGroups = km.distribution.map((d) => ({
    ...d,
    points: km.scatter_points.filter((p) => p.cluster === d.cluster),
  }));

  const centroidRows = centroidMode === 'original' ? km.centroids_original : km.centroids_scaled;
  const centroidCols = centroidRows[0]
    ? Object.keys(centroidRows[0]).filter((c) => !['cluster', 'label', 'color', 'size', 'share_pct'].includes(c))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">K-Means Clustering Workbench</h1>
          <p className="mt-1 text-sm text-slate-400">
            Tune hyperparameters, inspect Elbow (WCSS) &amp; Silhouette sweeps, explore PCA/feature projections, and analyze centroid profiles.
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowMpl((s) => !s)} className="btn-secondary text-xs">
            <ImageIcon className="h-3.5 w-3.5" /> {showMpl ? 'Interactive View' : 'Matplotlib Figures'}
          </button>
          <button onClick={() => execute(true)} disabled={running} className="btn-secondary text-xs border-violet-500/40 text-violet-300">
            <Sparkles className="h-3.5 w-3.5" /> Auto-Optimal K
          </button>
          <button onClick={() => execute(false)} disabled={running} className="btn-primary text-xs">
            <Play className="h-3.5 w-3.5" /> {running ? 'Running...' : 'Run K-Means'}
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="glass-card p-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5 items-end">
        <div>
          <div className="flex justify-between text-xs mb-1.5">
            <span className="uppercase tracking-wider text-slate-400 font-medium">Clusters (K)</span>
            <span className="font-mono font-bold text-sky-400 text-sm">{params.k}</span>
          </div>
          <input type="range" min={2} max={10} value={params.k} onChange={(e) => setParams({ ...params, k: Number(e.target.value) })} className="w-full accent-sky-400" />
        </div>
        <div>
          <label className="label-text">Initialization</label>
          <select className="input-field text-xs" value={params.init} onChange={(e) => setParams({ ...params, init: e.target.value })}>
            <option value="k-means++">k-means++ (smart)</option>
            <option value="random">random</option>
          </select>
        </div>
        <div>
          <label className="label-text">n_init</label>
          <input type="number" min={1} max={50} className="input-field font-mono text-xs" value={params.n_init} onChange={(e) => setParams({ ...params, n_init: Number(e.target.value) })} />
        </div>
        <div>
          <label className="label-text">max_iter</label>
          <input type="number" min={50} max={1000} step={50} className="input-field font-mono text-xs" value={params.max_iter} onChange={(e) => setParams({ ...params, max_iter: Number(e.target.value) })} />
        </div>
        <div>
          <label className="label-text">random_state</label>
          <input type="number" min={0} className="input-field font-mono text-xs" value={params.random_state} onChange={(e) => setParams({ ...params, random_state: Number(e.target.value) })} />
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        <div className="glass-card p-4">
          <div className="text-[11px] uppercase text-slate-400">Silhouette Score</div>
          <div className="mt-1 font-mono text-xl font-bold text-emerald-400">{km.metrics.silhouette.toFixed(4)}</div>
        </div>
        <div className="glass-card p-4">
          <div className="text-[11px] uppercase text-slate-400">Davies-Bouldin</div>
          <div className="mt-1 font-mono text-xl font-bold text-sky-400">{km.metrics.davies_bouldin.toFixed(4)}</div>
        </div>
        <div className="glass-card p-4">
          <div className="text-[11px] uppercase text-slate-400">Calinski-Harabasz</div>
          <div className="mt-1 font-mono text-xl font-bold text-violet-400">{km.metrics.calinski_harabasz.toFixed(1)}</div>
        </div>
        <div className="glass-card p-4">
          <div className="text-[11px] uppercase text-slate-400">Inertia (WCSS)</div>
          <div className="mt-1 font-mono text-xl font-bold text-amber-400">{km.metrics.inertia.toLocaleString()}</div>
        </div>
        <div className="glass-card p-4">
          <div className="text-[11px] uppercase text-slate-400">Suggested K</div>
          <div className="mt-1 font-mono text-sm font-bold text-slate-200">
            Sil: <span className="text-emerald-400">{km.optimal_k_silhouette}</span> &bull; Elbow: <span className="text-sky-400">{km.optimal_k_elbow}</span>
          </div>
        </div>
      </div>

      {showMpl ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div className="glass-card p-4">
            <h3 className="text-sm font-semibold text-white mb-2">Matplotlib: Elbow &amp; Silhouette Sweep</h3>
            <img src={api.chartUrl('elbow', imgBust)} alt="Elbow curve" className="w-full rounded-xl" />
          </div>
          <div className="glass-card p-4">
            <h3 className="text-sm font-semibold text-white mb-2">Matplotlib: Cluster Scatter &amp; Centroids</h3>
            <img src={api.chartUrl('scatter', imgBust)} alt="K-Means scatter" className="w-full rounded-xl" />
          </div>
        </div>
      ) : (
        <>
          {/* Elbow & Silhouette Sweep */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <div className="glass-card p-5">
              <h2 className="text-base font-semibold text-white">Elbow Method (WCSS / Inertia)</h2>
              <p className="text-xs text-slate-400 mb-3">Optimal bend detected at K = {km.optimal_k_elbow}</p>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={km.sweep}>
                    <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
                    <XAxis dataKey="k" tick={{ fill: '#94a3b8', fontSize: 11 }} stroke="#334155" />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} stroke="#334155" />
                    <Tooltip content={<ChartTooltip />} />
                    <ReferenceLine x={km.k} stroke="#fbbf24" strokeDasharray="4 4" label={{ value: `K=${km.k}`, fill: '#fbbf24', fontSize: 10 }} />
                    <Line type="monotone" dataKey="inertia" name="Inertia (WCSS)" stroke="#38bdf8" strokeWidth={2.5} dot={{ r: 4, fill: '#38bdf8' }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h2 className="text-base font-semibold text-white">Silhouette Score Sweep</h2>
              <p className="text-xs text-slate-400 mb-3">Peak silhouette separation at K = {km.optimal_k_silhouette}</p>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={km.sweep}>
                    <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
                    <XAxis dataKey="k" tick={{ fill: '#94a3b8', fontSize: 11 }} stroke="#334155" />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} stroke="#334155" />
                    <Tooltip content={<ChartTooltip />} />
                    <ReferenceLine x={km.k} stroke="#34d399" strokeDasharray="4 4" label={{ value: `K=${km.k}`, fill: '#34d399', fontSize: 10 }} />
                    <Line type="monotone" dataKey="silhouette" name="Silhouette" stroke="#a78bfa" strokeWidth={2.5} dot={{ r: 4, fill: '#a78bfa' }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Interactive Scatter with Axis Switcher + Per-cluster Silhouette */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="glass-card p-5 xl:col-span-2">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-white">Cluster Projection &amp; Centroids</h2>
                  <p className="text-xs text-slate-400">Switch between original features and PCA components</p>
                </div>
                <div className="flex gap-2 text-xs">
                  <select className="input-field py-1.5 text-xs w-40" value={xAxis} onChange={(e) => setXAxis(e.target.value)}>
                    {km.available_axes.map((a) => <option key={a} value={a}>X: {a}</option>)}
                  </select>
                  <select className="input-field py-1.5 text-xs w-40" value={yAxis} onChange={(e) => setYAxis(e.target.value)}>
                    {km.available_axes.map((a) => <option key={a} value={a}>Y: {a}</option>)}
                  </select>
                </div>
              </div>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 10, right: 16, bottom: 10, left: 0 }}>
                    <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
                    <XAxis type="number" dataKey={xAxis} name={xAxis} tick={{ fill: '#94a3b8', fontSize: 11 }} stroke="#334155" />
                    <YAxis type="number" dataKey={yAxis} name={yAxis} tick={{ fill: '#94a3b8', fontSize: 11 }} stroke="#334155" />
                    <ZAxis range={[36, 36]} />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const pt = payload[0].payload;
                        return (
                          <div className="rounded-xl border border-slate-700 bg-surface-900/95 px-3 py-2 text-xs shadow-2xl">
                            <div className="font-semibold text-white">{pt.id || `Centroid ${pt.label}`}</div>
                            <div className="text-slate-400">{pt.label}</div>
                            <div className="font-mono text-sky-300">{xAxis}: {pt[xAxis]}</div>
                            <div className="font-mono text-pink-300">{yAxis}: {pt[yAxis]}</div>
                          </div>
                        );
                      }}
                    />
                    {clusterGroups.map((g) => (
                      <Scatter key={g.cluster} name={g.label} data={g.points} fill={g.color} fillOpacity={0.8} />
                    ))}
                    <Scatter name="Centroids" data={km.centroids_plot} fill="#ffffff" shape="diamond" />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card p-5">
              <h2 className="text-base font-semibold text-white">Per-Cluster Silhouette</h2>
              <p className="text-xs text-slate-400 mb-3">Cohesion &amp; separation quality per cluster</p>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={km.per_cluster_silhouette} layout="vertical" margin={{ left: 10 }}>
                    <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" domain={[0, 1]} tick={{ fill: '#94a3b8', fontSize: 11 }} stroke="#334155" />
                    <YAxis type="category" dataKey="label" tick={{ fill: '#cbd5e1', fontSize: 11 }} stroke="#334155" width={68} />
                    <Tooltip content={<ChartTooltip formatter={(v) => Number(v).toFixed(4)} />} />
                    <ReferenceLine x={km.metrics.silhouette} stroke="#f8fafc" strokeDasharray="3 3" />
                    <Bar dataKey="mean_silhouette" name="Mean Silhouette" radius={[0, 6, 6, 0]}>
                      {km.per_cluster_silhouette.map((c) => <Cell key={c.cluster} fill={c.color} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Centroid Matrix & Radar Fingerprints */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="glass-card p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">Cluster Centroid Matrix</h2>
              <p className="text-xs text-slate-400">Mean feature values in original business units or scaled model space</p>
            </div>
            <div className="inline-flex rounded-xl border border-slate-800 bg-surface-900 p-1 text-xs">
              <button onClick={() => setCentroidMode('original')} className={`rounded-lg px-3 py-1 font-medium ${centroidMode === 'original' ? 'bg-sky-500 text-slate-950' : 'text-slate-400'}`}>Original</button>
              <button onClick={() => setCentroidMode('scaled')} className={`rounded-lg px-3 py-1 font-medium ${centroidMode === 'scaled' ? 'bg-sky-500 text-slate-950' : 'text-slate-400'}`}>Scaled</button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase text-slate-500">
                  <th className="py-2 pr-3">Cluster</th>
                  <th className="py-2 pr-3">Size</th>
                  {centroidCols.map((c) => (
                    <th key={c} className="whitespace-nowrap py-2 pr-3">{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {centroidRows.map((row) => (
                  <tr key={row.cluster} className="hover:bg-slate-800/30">
                    <td className="py-2.5 pr-3 font-semibold text-white whitespace-nowrap">
                      <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: row.color }} />
                      {row.label}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-400">{row.size}</td>
                    {centroidCols.map((c) => (
                      <td key={c} className="py-2.5 pr-3 font-mono text-slate-200">{row[c]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="glass-card p-5">
          <h2 className="text-base font-semibold text-white">Radar Fingerprints</h2>
          <p className="text-xs text-slate-400 mb-2">Normalized 0–100 behavioral signature</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={km.radar_data}>
                <PolarGrid stroke="#334155" />
                <PolarAngleAxis dataKey="feature" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                {km.distribution.slice(0, 6).map((d, i) => (
                  <Radar
                    key={d.cluster}
                    name={d.label}
                    dataKey={d.label}
                    stroke={COLORS[i % COLORS.length]}
                    fill={COLORS[i % COLORS.length]}
                    fillOpacity={0.14}
                  />
                ))}
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Tooltip content={<ChartTooltip />} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
