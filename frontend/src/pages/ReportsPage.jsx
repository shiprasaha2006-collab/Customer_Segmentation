import React, { useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  FileJson,
  FileText,
  Archive,
  Download,
  Trash2,
  Clock,
  Image as ImageIcon,
} from 'lucide-react';
import { api } from '../api/client';

export default function ReportsPage({ appState, refreshState, notify }) {
  const [charts, setCharts] = useState([]);
  const [loadingCharts, setLoadingCharts] = useState(false);

  useEffect(() => {
    setLoadingCharts(true);
    api.listCharts()
      .then((res) => setCharts(res.charts || []))
      .catch(() => {})
      .finally(() => setLoadingCharts(false));
  }, [appState?.active_dataset_id, appState?.kmeans?.k, appState?.hierarchical?.k]);

  const handleDeleteRun = async (id) => {
    try {
      await api.deleteRun(id);
      await refreshState(true);
      notify('Run removed from SQLite archive');
    } catch (err) {
      notify(`Error: ${err.message}`);
    }
  };

  const exports = [
    {
      title: 'Segmented Dataset (CSV)',
      desc: 'Cleaned customer rows enriched with K-Means, Hierarchical, Persona, Churn Risk & Revenue columns.',
      icon: FileSpreadsheet,
      accent: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/25',
      url: api.exportUrl('csv'),
      btn: 'Download CSV',
    },
    {
      title: 'Analytics Report (JSON)',
      desc: 'Complete structured JSON payload containing preprocessing summary, metrics, comparison & personas.',
      icon: FileJson,
      accent: 'text-sky-400 bg-sky-500/10 border-sky-500/25',
      url: api.exportUrl('json'),
      btn: 'Download JSON',
    },
    {
      title: 'Executive HTML / PDF Report',
      desc: 'Standalone printable dark-to-light executive report embedding all 6 Matplotlib/Seaborn figures.',
      icon: FileText,
      accent: 'text-violet-400 bg-violet-500/10 border-violet-500/25',
      url: api.exportUrl('html'),
      btn: 'Download HTML/PDF',
    },
    {
      title: '6-Chart PNG Bundle (ZIP)',
      desc: 'Archive of all 6 high-resolution (150 DPI) dark-theme Matplotlib & Seaborn publication charts.',
      icon: Archive,
      accent: 'text-pink-400 bg-pink-500/10 border-pink-500/25',
      url: api.exportUrl('charts-zip'),
      btn: 'Download ZIP',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Reports, Charts &amp; Export Hub</h1>
        <p className="mt-1 text-sm text-slate-400">
          Download production-ready deliverables, preview all 6 high-resolution analytical figures, and manage the SQLite analysis history archive.
        </p>
      </div>

      {/* 4 Export Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {exports.map((ex) => {
          const Icon = ex.icon;
          return (
            <div key={ex.title} className="glass-card p-5 flex flex-col justify-between gap-4">
              <div>
                <div className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border ${ex.accent}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-3 text-sm font-bold text-white">{ex.title}</h2>
                <p className="mt-1 text-xs text-slate-400 leading-relaxed">{ex.desc}</p>
              </div>
              <a href={ex.url} className="btn-primary text-xs w-full" download>
                <Download className="h-3.5 w-3.5" /> {ex.btn}
              </a>
            </div>
          );
        })}
      </div>

      {/* 6 High-Res Matplotlib/Seaborn PNG Gallery */}
      <div className="glass-card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <ImageIcon className="h-4 w-4 text-pink-400" /> High-Resolution Figure Bundle (6 PNGs)
            </h2>
            <p className="text-xs text-slate-400">Generated server-side with Matplotlib &amp; Seaborn dark analytics theme</p>
          </div>
          {loadingCharts && <span className="text-xs text-sky-400">Rendering figures...</span>}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {charts.map((c) => (
            <div key={c.name} className="rounded-xl border border-slate-800 bg-surface-900/70 p-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-mono text-slate-300">{c.name}</span>
                <span className="text-slate-500">{(c.size_bytes / 1024).toFixed(0)} KB</span>
              </div>
              <img src={c.data_uri} alt={c.name} className="w-full rounded-lg border border-slate-800/80" />
            </div>
          ))}
        </div>
      </div>

      {/* SQLite Analysis History Archive */}
      <div className="glass-card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <Clock className="h-4 w-4 text-sky-400" /> SQLite Analysis Run Archive
            </h2>
            <p className="text-xs text-slate-400">Persistent audit trail of clustering experiments and benchmarks</p>
          </div>
          <span className="text-xs font-mono text-slate-400">{appState?.recent_runs?.length || 0} logged runs</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase text-slate-500">
                <th className="py-2 pr-3">ID</th>
                <th className="py-2 pr-3">Dataset</th>
                <th className="py-2 pr-3">Algorithm</th>
                <th className="py-2 pr-3">K</th>
                <th className="py-2 pr-3">Silhouette</th>
                <th className="py-2 pr-3">Davies-Bouldin</th>
                <th className="py-2 pr-3">Calinski-H.</th>
                <th className="py-2 pr-3">Timestamp</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {(appState?.recent_runs || []).map((r) => (
                <tr key={r.id} className="hover:bg-slate-800/30">
                  <td className="py-2.5 pr-3 font-mono text-slate-500">#{r.id}</td>
                  <td className="py-2.5 pr-3 text-slate-200 max-w-[180px] truncate">{r.dataset_name}</td>
                  <td className="py-2.5 pr-3">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${
                      r.algorithm === 'kmeans' ? 'bg-sky-500/15 text-sky-300' :
                      r.algorithm === 'hierarchical' ? 'bg-pink-500/15 text-pink-300' :
                      'bg-emerald-500/15 text-emerald-300'
                    }`}>{r.algorithm}</span>
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-white">{r.k}</td>
                  <td className="py-2.5 pr-3 font-mono text-emerald-300">{r.silhouette?.toFixed(4) ?? '—'}</td>
                  <td className="py-2.5 pr-3 font-mono text-sky-300">{r.davies_bouldin?.toFixed(4) ?? '—'}</td>
                  <td className="py-2.5 pr-3 font-mono text-violet-300">{r.calinski_harabasz?.toFixed(1) ?? '—'}</td>
                  <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-500">{new Date(r.created_at).toLocaleString()}</td>
                  <td className="py-2.5">
                    <button onClick={() => handleDeleteRun(r.id)} className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
