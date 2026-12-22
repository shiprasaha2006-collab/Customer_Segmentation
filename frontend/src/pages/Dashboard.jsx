import React, { useEffect, useState } from 'react';
import {
  Users,
  Layers,
  DollarSign,
  ShoppingBag,
  Repeat,
  ArrowRight,
  Clock,
  Sparkles,
  Upload,
  Scale,
  FileDown,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
} from 'recharts';
import { api } from '../api/client';
import KpiCard from '../components/KpiCard';
import ChartTooltip from '../components/ChartTooltip';

export default function Dashboard({ appState, onNavigate }) {
  const [dash, setDash] = useState(null);
  const [histMode, setHistMode] = useState('spending');

  useEffect(() => {
    api.getDashboard().then(setDash).catch(() => {});
  }, [appState?.active_dataset_id, appState?.kmeans?.k, appState?.recent_runs?.length]);

  const kpis = dash?.kpis || {
    total_customers: appState?.preprocessing?.clean_rows || 0,
    clusters: appState?.kmeans?.k || 0,
    avg_income: 0,
    avg_spending: 0,
    avg_frequency: 0,
    silhouette: appState?.kmeans?.metrics?.silhouette || 0,
  };

  const scatterPoints = dash?.scatter_points || appState?.kmeans?.scatter_points || [];
  const centroids = dash?.centroids_plot || appState?.kmeans?.centroids_plot || [];
  const distribution = dash?.distribution || appState?.kmeans?.distribution || [];
  const personas = dash?.personas || appState?.insights?.personas || [];
  const recentRuns = dash?.recent_runs || appState?.recent_runs || [];
  const histData = dash?.histograms?.[histMode]?.bins || [];

  const xKey = scatterPoints[0]?.['Annual Income (k$)'] !== undefined ? 'Annual Income (k$)' : 'PC1';
  const yKey = scatterPoints[0]?.['Spending Score (1-100)'] !== undefined ? 'Spending Score (1-100)' : 'PC2';

  // Group scatter points by cluster for clean legend & coloring
  const clusterGroups = distribution.map((d) => ({
    ...d,
    points: scatterPoints.filter((p) => p.cluster === d.cluster),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/25 bg-sky-500/10 px-3 py-1 text-[11px] font-semibold text-sky-300">
            <Sparkles className="h-3 w-3" /> Active Cohort: {appState?.active_dataset_name}
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-white">Executive Segmentation Dashboard</h1>
          <p className="mt-1 text-sm text-slate-400">
            Real-time overview of K-Means &amp; Hierarchical clustering performance, customer distributions, and business personas.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => onNavigate('dataset')} className="btn-secondary text-xs">
            <Upload className="h-3.5 w-3.5" /> Import CSV
          </button>
          <button onClick={() => onNavigate('comparison')} className="btn-secondary text-xs">
            <Scale className="h-3.5 w-3.5" /> Compare Models
          </button>
          <button onClick={() => onNavigate('reports')} className="btn-primary text-xs">
            <FileDown className="h-3.5 w-3.5" /> Export Report
          </button>
        </div>
      </div>

      {/* 5 Animated KPI Counters */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard label="Total Customers" value={kpis.total_customers} icon={Users} accent="sky" sub="Cleaned records" />
        <KpiCard label="Active Clusters" value={kpis.clusters} icon={Layers} accent="violet" sub={`Silhouette ${Number(kpis.silhouette).toFixed(3)}`} />
        <KpiCard label="Avg Annual Income" value={kpis.avg_income} prefix="$" suffix="k" decimals={1} icon={DollarSign} accent="emerald" sub="Gross household" />
        <KpiCard label="Avg Spending Score" value={kpis.avg_spending} suffix="/100" decimals={1} icon={ShoppingBag} accent="pink" sub="Propensity index" />
        <KpiCard label="Avg Purchase Freq" value={kpis.avg_frequency} suffix="/yr" decimals={1} icon={Repeat} accent="amber" sub="Orders per year" />
      </div>

      {/* Primary Scatter + Donut */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="glass-card p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">{xKey} vs {yKey}</h2>
              <p className="text-xs text-slate-400">K-Means cluster boundaries with projected centroid markers</p>
            </div>
            <button onClick={() => onNavigate('kmeans')} className="text-xs font-medium text-sky-400 hover:text-sky-300 inline-flex items-center gap-1">
              Open K-Means <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 16, bottom: 16, left: 0 }}>
                <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
                <XAxis type="number" dataKey={xKey} name={xKey} tick={{ fill: '#94a3b8', fontSize: 11 }} stroke="#334155" />
                <YAxis type="number" dataKey={yKey} name={yKey} tick={{ fill: '#94a3b8', fontSize: 11 }} stroke="#334155" />
                <ZAxis range={[38, 38]} />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3', stroke: '#475569' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const pt = payload[0].payload;
                    return (
                      <div className="rounded-xl border border-slate-700 bg-surface-900/95 px-3 py-2 text-xs shadow-2xl">
                        <div className="font-semibold text-white">{pt.id || pt.label}</div>
                        <div className="text-slate-400">{pt.label}</div>
                        <div className="mt-1 font-mono text-sky-300">{xKey}: {pt[xKey]}</div>
                        <div className="font-mono text-pink-300">{yKey}: {pt[yKey]}</div>
                      </div>
                    );
                  }}
                />
                {clusterGroups.map((g) => (
                  <Scatter key={g.cluster} name={g.label} data={g.points} fill={g.color} fillOpacity={0.82} />
                ))}
                <Scatter name="Centroids" data={centroids} fill="#ffffff" shape="diamond" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Cluster Distribution Donut */}
        <div className="glass-card p-5">
          <h2 className="text-base font-semibold text-white">Cluster Distribution</h2>
          <p className="text-xs text-slate-400">Share of active customer base</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={distribution} dataKey="count" nameKey="label" innerRadius={56} outerRadius={86} paddingAngle={3} stroke="#0b1120" strokeWidth={2}>
                  {distribution.map((d) => (
                    <Cell key={d.cluster} fill={d.color} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip formatter={(v) => `${v} customers`} />} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-2 mt-2">
            {distribution.map((d) => (
              <div key={d.cluster} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} />
                  {d.label}
                </span>
                <span className="font-mono text-slate-400">
                  <strong className="text-slate-100">{d.count}</strong> ({d.pct}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Histogram + Quick Actions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="glass-card p-5 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">Customer Distribution Histogram</h2>
              <p className="text-xs text-slate-400">{dash?.histograms?.[histMode]?.label || 'Metric distribution'}</p>
            </div>
            <div className="inline-flex rounded-xl border border-slate-800 bg-surface-900 p-1 text-xs">
              <button
                onClick={() => setHistMode('spending')}
                className={`rounded-lg px-3 py-1 font-medium transition ${histMode === 'spending' ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-white'}`}
              >
                Spending
              </button>
              <button
                onClick={() => setHistMode('income')}
                className={`rounded-lg px-3 py-1 font-medium transition ${histMode === 'income' ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-white'}`}
              >
                Income
              </button>
            </div>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={histData}>
                <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="range" tick={{ fill: '#94a3b8', fontSize: 10 }} stroke="#334155" />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} stroke="#334155" />
                <Tooltip content={<ChartTooltip formatter={(v) => `${v} customers`} />} />
                <Bar dataKey="count" name="Customers" radius={[6, 6, 0, 0]} fill={histMode === 'spending' ? '#a78bfa' : '#38bdf8'} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="glass-card p-5 flex flex-col">
          <h2 className="text-base font-semibold text-white">Quick Actions</h2>
          <p className="text-xs text-slate-400 mb-4">Jump directly into any ML workflow</p>
          <div className="space-y-2.5 flex-1">
            {[
              { label: 'Preprocess & Run PCA', sub: 'Handle outliers, scale & encode', page: 'preprocessing', color: 'text-sky-400' },
              { label: 'Auto-Find Optimal K', sub: 'Elbow + Silhouette K-sweep', page: 'kmeans', color: 'text-violet-400' },
              { label: 'Inspect Dendrogram', sub: 'Interactive merge tree & cut-line', page: 'hierarchical', color: 'text-pink-400' },
              { label: 'Predict New Customer', sub: 'Live persona scoring & playbook', page: 'insights', color: 'text-emerald-400' },
              { label: 'Download Executive Pack', sub: 'CSV, JSON, HTML/PDF & 6 PNGs', page: 'reports', color: 'text-amber-400' },
            ].map((act) => (
              <button
                key={act.page}
                onClick={() => onNavigate(act.page)}
                className="flex w-full items-center justify-between rounded-xl border border-slate-800/80 bg-surface-900/70 px-3.5 py-2.5 text-left transition hover:border-slate-700 hover:bg-slate-800/70"
              >
                <div>
                  <div className={`text-xs font-semibold ${act.color}`}>{act.label}</div>
                  <div className="text-[11px] text-slate-500">{act.sub}</div>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Personas Overview + Recent Analysis History */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="glass-card p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">Segmentation Overview Personas</h2>
              <p className="text-xs text-slate-400">Dynamically profiled retail cohorts from active cluster assignments</p>
            </div>
            <button onClick={() => onNavigate('insights')} className="text-xs font-medium text-sky-400 hover:text-sky-300 inline-flex items-center gap-1">
              Full Playbooks <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {personas.map((p) => (
              <div key={p.cluster} className="rounded-xl border border-slate-800/80 bg-surface-900/60 p-3.5" style={{ borderLeft: `3px solid ${p.color}` }}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-white">{p.name}</div>
                    <div className="text-[11px] text-slate-400">{p.tagline}</div>
                  </div>
                  <span className="shrink-0 rounded-full bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                    {p.count} ({p.share_pct}%)
                  </span>
                </div>
                <div className="mt-2.5 flex items-center gap-4 text-[11px] text-slate-400">
                  <span>Income: <strong className="text-slate-200">${p.metrics.avg_income}k</strong></span>
                  <span>Spend: <strong className="text-slate-200">{p.metrics.avg_spending}</strong></span>
                  <span>Rev: <strong className="text-emerald-400">{p.revenue_share_pct}%</strong></span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <Clock className="h-4 w-4 text-sky-400" /> Recent History
            </h2>
            <span className="text-[11px] text-slate-500">SQLite log</span>
          </div>
          <div className="space-y-2.5">
            {recentRuns.slice(0, 6).map((r) => (
              <div key={r.id} className="rounded-xl border border-slate-800/70 bg-surface-900/60 px-3 py-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold capitalize text-slate-200">{r.algorithm} (K={r.k})</span>
                  <span className="font-mono text-[11px] text-sky-400">Sil {r.silhouette?.toFixed(3) ?? '—'}</span>
                </div>
                <div className="mt-0.5 truncate text-[10px] text-slate-500">
                  {r.dataset_name} &bull; {new Date(r.created_at).toLocaleString()}
                </div>
              </div>
            ))}
            {!recentRuns.length && <div className="text-xs text-slate-500">No runs logged yet.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
