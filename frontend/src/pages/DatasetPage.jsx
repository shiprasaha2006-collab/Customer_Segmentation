import React, { useCallback, useEffect, useState } from 'react';
import {
  UploadCloud,
  Database,
  Trash2,
  CheckCircle2,
  Sparkles,
  Search,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
} from 'lucide-react';
import { api } from '../api/client';

export default function DatasetPage({ appState, refreshState, notify }) {
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [genForm, setGenForm] = useState({
    name: 'Synthetic Q4 Retail Cohort',
    n_samples: 350,
    n_segments: 5,
    seed: 101,
    missing_rate: 0.05,
    outlier_rate: 0.03,
    include_duplicates: true,
    activate: true,
  });

  // Table explorer state
  const [table, setTable] = useState({ rows: [], columns: [], total: 0, page: 1, total_pages: 1, available_clusters: [] });
  const [search, setSearch] = useState('');
  const [clusterFilter, setClusterFilter] = useState('all');
  const [sortBy, setSortBy] = useState('');
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(1);

  const loadTable = useCallback(async () => {
    if (!appState?.active_dataset_id) return;
    try {
      const data = await api.getTable(appState.active_dataset_id, {
        search,
        cluster: clusterFilter,
        sort_by: sortBy,
        sort_dir: sortDir,
        page,
        page_size: 15,
      });
      setTable(data);
    } catch {
      // ignore
    }
  }, [appState?.active_dataset_id, search, clusterFilter, sortBy, sortDir, page]);

  useEffect(() => {
    loadTable();
  }, [loadTable, appState?.kmeans?.k]);

  const handleFile = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      await api.uploadDataset(file);
      await refreshState(true);
      setPage(1);
      notify(`Uploaded & activated "${file.name}"`);
    } catch (err) {
      notify(`Upload error: ${err.message}`);
    } finally {
      setUploading(false);
    }
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    setGenerating(true);
    try {
      await api.generateDataset(genForm);
      await refreshState(true);
      setPage(1);
      notify(`Generated cohort "${genForm.name}"`);
    } catch (err) {
      notify(`Generation error: ${err.message}`);
    } finally {
      setGenerating(false);
    }
  };

  const handleActivate = async (id) => {
    try {
      await api.activateDataset(id);
      await refreshState(true);
      setPage(1);
      notify('Active dataset switched & pipeline refreshed');
    } catch (err) {
      notify(`Error: ${err.message}`);
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.deleteDataset(id);
      await refreshState(true);
      notify('Dataset deleted from SQLite');
    } catch (err) {
      notify(`Error: ${err.message}`);
    }
  };

  const toggleSort = (col) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('asc');
    }
    setPage(1);
  };

  const diag = appState?.diagnostics;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Customer Dataset Manager</h1>
        <p className="mt-1 text-sm text-slate-400">
          Upload custom CSV files, generate synthetic retail cohorts with realistic noise, inspect schema quality, and explore segmented records.
        </p>
      </div>

      {/* Upload + Generator */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Drag-and-drop CSV */}
        <div className="glass-card p-5">
          <h2 className="text-base font-semibold text-white mb-1">Upload CSV Dataset</h2>
          <p className="text-xs text-slate-400 mb-4">Stored persistently in SQLite &amp; auto-profiled through the ML pipeline.</p>
          <label
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleFile(e.dataTransfer.files?.[0]);
            }}
            className={`flex h-48 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed transition ${
              dragging ? 'border-sky-400 bg-sky-500/10' : 'border-slate-700 bg-surface-900/60 hover:border-slate-600'
            }`}
          >
            <UploadCloud className={`h-9 w-9 ${dragging ? 'text-sky-400' : 'text-slate-500'}`} />
            <div className="mt-3 text-sm font-semibold text-slate-200">
              {uploading ? 'Uploading & analyzing CSV...' : 'Drop your customer CSV here, or click to browse'}
            </div>
            <div className="mt-1 text-xs text-slate-500">Minimum 10 rows &amp; 2 columns &bull; UTF-8 CSV supported</div>
            <input
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
          </label>

          {/* Saved SQLite Datasets */}
          <div className="mt-5">
            <div className="label-text">Saved SQLite Datasets ({appState?.datasets?.length || 0})</div>
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {(appState?.datasets || []).map((ds) => {
                const isActive = ds.id === appState.active_dataset_id;
                return (
                  <div
                    key={ds.id}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-xs ${
                      isActive ? 'border-sky-500/40 bg-sky-500/10' : 'border-slate-800 bg-surface-900/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 font-semibold text-slate-100 truncate">
                        <Database className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                        <span className="truncate">{ds.name}</span>
                        {isActive && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {ds.row_count} rows &bull; {ds.col_count} cols &bull; <span className="capitalize">{ds.source}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 ml-2">
                      {!isActive && (
                        <button onClick={() => handleActivate(ds.id)} className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-sky-300 hover:bg-slate-700">
                          Activate
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(ds.id)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400"
                        title="Delete dataset"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Synthetic Cohort Generator */}
        <form onSubmit={handleGenerate} className="glass-card p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-violet-400" /> Synthetic Cohort Generator
            </h2>
            <p className="text-xs text-slate-400">Create realistic retail customer datasets with optional missing values, outliers &amp; duplicates.</p>
          </div>
          <div>
            <label className="label-text">Dataset Name</label>
            <input className="input-field" value={genForm.name} onChange={(e) => setGenForm({ ...genForm, name: e.target.value })} required />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="label-text">Customers</label>
              <input type="number" min={50} max={5000} className="input-field font-mono" value={genForm.n_samples} onChange={(e) => setGenForm({ ...genForm, n_samples: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label-text">Segments</label>
              <input type="number" min={3} max={6} className="input-field font-mono" value={genForm.n_segments} onChange={(e) => setGenForm({ ...genForm, n_segments: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label-text">Seed</label>
              <input type="number" min={0} className="input-field font-mono" value={genForm.seed} onChange={(e) => setGenForm({ ...genForm, seed: Number(e.target.value) })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Missing Values Rate</span>
                <span className="font-mono text-amber-300">{Math.round(genForm.missing_rate * 100)}%</span>
              </div>
              <input type="range" min={0} max={0.25} step={0.01} value={genForm.missing_rate} onChange={(e) => setGenForm({ ...genForm, missing_rate: Number(e.target.value) })} className="w-full accent-amber-400" />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Outlier Injection Rate</span>
                <span className="font-mono text-pink-300">{Math.round(genForm.outlier_rate * 100)}%</span>
              </div>
              <input type="range" min={0} max={0.15} step={0.01} value={genForm.outlier_rate} onChange={(e) => setGenForm({ ...genForm, outlier_rate: Number(e.target.value) })} className="w-full accent-pink-400" />
            </div>
          </div>
          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input type="checkbox" checked={genForm.include_duplicates} onChange={(e) => setGenForm({ ...genForm, include_duplicates: e.target.checked })} className="rounded accent-sky-500" />
              Include duplicate records
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input type="checkbox" checked={genForm.activate} onChange={(e) => setGenForm({ ...genForm, activate: e.target.checked })} className="rounded accent-sky-500" />
              Activate immediately
            </label>
          </div>
          <button type="submit" disabled={generating} className="btn-primary w-full">
            <Sparkles className="h-4 w-4" /> {generating ? 'Generating Cohort...' : 'Generate & Save Cohort'}
          </button>
        </form>
      </div>

      {/* Column Schema Quality Diagnostics */}
      {diag && (
        <div className="glass-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-white">Column Schema &amp; Quality Diagnostics</h2>
              <p className="text-xs text-slate-400">Automated missingness, uniqueness, distribution, and IQR outlier audit</p>
            </div>
            <div className="flex flex-wrap gap-3 text-xs">
              <span className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-emerald-300">
                Quality Score: <strong>{diag.quality_score}%</strong>
              </span>
              <span className="rounded-xl border border-slate-700 bg-surface-900 px-3 py-1 font-mono text-slate-300">
                Missing: {diag.missing_total} ({diag.missing_pct}%)
              </span>
              <span className="rounded-xl border border-slate-700 bg-surface-900 px-3 py-1 font-mono text-slate-300">
                Duplicates: {diag.duplicate_count}
              </span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase text-slate-500">
                  <th className="py-2 pr-3">Column</th>
                  <th className="py-2 pr-3">Kind</th>
                  <th className="py-2 pr-3">Missing</th>
                  <th className="py-2 pr-3">Unique</th>
                  <th className="py-2 pr-3">Min / Max</th>
                  <th className="py-2 pr-3">Mean / Median</th>
                  <th className="py-2 pr-3">Outliers</th>
                  <th className="py-2">Sample</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {diag.columns.map((col) => (
                  <tr key={col.name} className="hover:bg-slate-800/30">
                    <td className="py-2.5 pr-3 font-medium text-slate-100">{col.name}</td>
                    <td className="py-2.5 pr-3">
                      <span className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        col.kind === 'numeric' ? 'bg-sky-500/15 text-sky-300' :
                        col.kind === 'categorical' ? 'bg-violet-500/15 text-violet-300' :
                        'bg-slate-700 text-slate-300'
                      }`}>{col.kind}</span>
                    </td>
                    <td className={`py-2.5 pr-3 font-mono ${col.missing_count > 0 ? 'text-amber-300' : 'text-slate-400'}`}>
                      {col.missing_count} ({col.missing_pct}%)
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-300">{col.unique_count}</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-400">
                      {col.min !== undefined ? `${col.min} / ${col.max}` : '—'}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-400">
                      {col.mean !== undefined ? `${col.mean} / ${col.median}` : '—'}
                    </td>
                    <td className={`py-2.5 pr-3 font-mono ${(col.outlier_count || 0) > 0 ? 'text-pink-300' : 'text-slate-500'}`}>
                      {col.outlier_count ?? '—'}
                    </td>
                    <td className="py-2.5 font-mono text-[11px] text-slate-500 truncate max-w-[180px]">
                      {col.sample_values.join(', ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Searchable, Sortable, Cluster-Filterable Customer Table */}
      <div className="glass-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">Customer Records Explorer</h2>
            <p className="text-xs text-slate-400">{table.total.toLocaleString()} matching records with assigned cluster &amp; persona labels</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
              <input
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="Search ID, category, persona..."
                className="input-field pl-8 w-56 text-xs"
              />
            </div>
            <select
              value={clusterFilter}
              onChange={(e) => { setClusterFilter(e.target.value); setPage(1); }}
              className="input-field w-40 text-xs"
            >
              <option value="all">All Clusters</option>
              {table.available_clusters.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase text-slate-500">
                {table.columns.map((col) => (
                  <th key={col} className="whitespace-nowrap py-2.5 pr-4">
                    <button onClick={() => toggleSort(col)} className="inline-flex items-center gap-1 hover:text-white">
                      {col}
                      <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {table.rows.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-800/35">
                  {table.columns.map((col) => (
                    <td key={col} className="whitespace-nowrap py-2 pr-4 font-mono text-[11px] text-slate-300">
                      {col === 'Cluster' ? (
                        <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300">{row[col]}</span>
                      ) : col === 'Persona' ? (
                        <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-300">{row[col]}</span>
                      ) : (
                        row[col] ?? '—'
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
          <span>Page <strong className="text-white">{table.page}</strong> of <strong className="text-white">{table.total_pages}</strong></span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="btn-secondary px-2.5 py-1.5 text-xs">
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <button disabled={page >= table.total_pages} onClick={() => setPage((p) => p + 1)} className="btn-secondary px-2.5 py-1.5 text-xs">
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
