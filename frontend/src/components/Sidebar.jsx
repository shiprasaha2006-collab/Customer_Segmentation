import React from 'react';
import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  Database,
  SlidersHorizontal,
  ScatterChart,
  GitFork,
  Scale,
  Lightbulb,
  FileDown,
  Info,
  Sparkles,
} from 'lucide-react';

export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, desc: 'Overview & KPIs' },
  { id: 'dataset', label: 'Customer Dataset', icon: Database, desc: 'Upload & cohort' },
  { id: 'preprocessing', label: 'Data Preprocessing', icon: SlidersHorizontal, desc: 'Clean, scale & PCA' },
  { id: 'kmeans', label: 'K-Means Clustering', icon: ScatterChart, desc: 'Elbow & centroids' },
  { id: 'hierarchical', label: 'Hierarchical', icon: GitFork, desc: 'Linkage & dendrogram' },
  { id: 'comparison', label: 'Comparison', icon: Scale, desc: 'Benchmark models' },
  { id: 'insights', label: 'Customer Insights', icon: Lightbulb, desc: 'Personas & predictor' },
  { id: 'reports', label: 'Reports & Export', icon: FileDown, desc: 'CSV, HTML, PNG ZIP' },
  { id: 'about', label: 'About Project', icon: Info, desc: 'Math & architecture' },
];

export default function Sidebar({ activePage, onNavigate, datasetName, online, rowCount }) {
  return (
    <aside className="fixed left-0 top-0 z-30 flex h-screen w-64 flex-col border-r border-slate-800/80 bg-surface-900/95 backdrop-blur-xl">
      <div className="flex items-center gap-3 border-b border-slate-800/80 px-5 py-5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-violet-500 shadow-lg shadow-sky-500/20">
          <Sparkles className="h-5 w-5 text-slate-950" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-sm font-bold tracking-tight text-white">SegStudio ML</div>
          <div className="truncate text-[11px] text-slate-400">Customer Segmentation</div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                active ? 'text-white' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-100'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="sidebarActivePill"
                  className="absolute inset-0 rounded-xl border border-sky-500/30 bg-gradient-to-r from-sky-500/15 to-violet-500/10"
                  transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                />
              )}
              <Icon className={`relative z-10 h-4 w-4 shrink-0 ${active ? 'text-sky-400' : 'text-slate-500 group-hover:text-slate-300'}`} />
              <div className="relative z-10 min-w-0 flex-1">
                <div className="truncate text-xs font-semibold">{item.label}</div>
                <div className="truncate text-[10px] text-slate-500">{item.desc}</div>
              </div>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-800/80 p-4">
        <div className="rounded-xl border border-slate-800 bg-surface-950/70 p-3">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400">FastAPI Engine</span>
            <span className={`inline-flex items-center gap-1.5 font-medium ${online ? 'text-emerald-400' : 'text-rose-400'}`}>
              <span className={`h-2 w-2 rounded-full ${online ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'}`} />
              {online ? 'Online' : 'Offline'}
            </span>
          </div>
          <div className="mt-2 truncate text-xs font-semibold text-slate-200" title={datasetName}>
            {datasetName || 'No dataset active'}
          </div>
          {rowCount > 0 && <div className="text-[11px] text-slate-500">{rowCount.toLocaleString()} records loaded</div>}
        </div>
      </div>
    </aside>
  );
}
