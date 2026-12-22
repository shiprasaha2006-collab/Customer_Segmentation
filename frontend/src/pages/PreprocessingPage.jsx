import React, { useEffect, useState } from 'react';
import { SlidersHorizontal, Play, CheckCircle2, ArrowRight } from 'lucide-react';
import { api } from '../api/client';
import HeatmapTable from '../components/HeatmapTable';

export default function PreprocessingPage({ appState, refreshState, notify }) {
  const diag = appState?.diagnostics;
  const prep = appState?.preprocessing;

  const [form, setForm] = useState({
    selected_features: prep?.config?.selected_features || diag?.default_features || [],
    missing_strategy: prep?.config?.missing_strategy || 'median',
    remove_duplicates: prep?.config?.remove_duplicates ?? true,
    outlier_strategy: prep?.config?.outlier_strategy || 'iqr_clip',
    outlier_threshold: prep?.config?.outlier_threshold ?? 1.5,
    categorical_encoding: prep?.config?.categorical_encoding || 'label',
    scaler: prep?.config?.scaler || 'standard',
    use_pca: prep?.config?.use_pca ?? false,
    pca_components: prep?.config?.pca_components ?? 2,
  });
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (prep?.config) {
      setForm({
        selected_features: prep.config.selected_features || [],
        missing_strategy: prep.config.missing_strategy || 'median',
        remove_duplicates: prep.config.remove_duplicates ?? true,
        outlier_strategy: prep.config.outlier_strategy || 'iqr_clip',
        outlier_threshold: prep.config.outlier_threshold ?? 1.5,
        categorical_encoding: prep.config.categorical_encoding || 'label',
        scaler: prep.config.scaler || 'standard',
        use_pca: prep.config.use_pca ?? false,
        pca_components: prep.config.pca_components ?? 2,
      });
    }
  }, [appState?.active_dataset_id]);

  const selectableCols = [...(diag?.numeric_columns || []), ...(diag?.categorical_columns || [])];

  const toggleFeature = (col) => {
    setForm((prev) => {
      const exists = prev.selected_features.includes(col);
      const next = exists ? prev.selected_features.filter((c) => c !== col) : [...prev.selected_features, col];
      return { ...prev, selected_features: next };
    });
  };

  const handleApply = async () => {
    if (form.selected_features.length < 2) {
      notify('Select at least 2 features before running preprocessing.');
      return;
    }
    setRunning(true);
    try {
      await api.preprocess(form);
      await refreshState(true);
      notify('Preprocessing pipeline applied & models updated!');
    } catch (err) {
      notify(`Error: ${err.message}`);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Data Preprocessing Pipeline</h1>
          <p className="mt-1 text-sm text-slate-400">
            Configure feature selection, imputation, outlier treatment, categorical encoding, scaling, and optional PCA transformation.
          </p>
        </div>
        <button onClick={handleApply} disabled={running} className="btn-primary">
          <Play className="h-4 w-4" /> {running ? 'Processing...' : 'Apply & Re-run Pipeline'}
        </button>
      </div>

      {/* Config Panel */}
      <div className="glass-card p-5 space-y-5">
        <div>
          <label className="label-text">Feature Selection ({form.selected_features.length} selected)</label>
          <div className="flex flex-wrap gap-2">
            {selectableCols.map((col) => {
              const active = form.selected_features.includes(col);
              const isCat = diag?.categorical_columns?.includes(col);
              return (
                <button
                  key={col}
                  type="button"
                  onClick={() => toggleFeature(col)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? isCat
                        ? 'border-violet-500/50 bg-violet-500/20 text-violet-200'
                        : 'border-sky-500/50 bg-sky-500/20 text-sky-200'
                      : 'border-slate-700/80 bg-surface-900 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {active && <CheckCircle2 className="mr-1.5 inline h-3 w-3" />}
                  {col}
                  {isCat && <span className="ml-1.5 text-[10px] opacity-70">cat</span>}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label-text">Missing Value Strategy</label>
            <select className="input-field" value={form.missing_strategy} onChange={(e) => setForm({ ...form, missing_strategy: e.target.value })}>
              <option value="median">Impute Median</option>
              <option value="mean">Impute Mean</option>
              <option value="mode">Impute Mode</option>
              <option value="drop">Drop Rows</option>
            </select>
          </div>
          <div>
            <label className="label-text">Outlier Treatment</label>
            <select className="input-field" value={form.outlier_strategy} onChange={(e) => setForm({ ...form, outlier_strategy: e.target.value })}>
              <option value="iqr_clip">IQR Clip (Winsorize)</option>
              <option value="iqr_drop">IQR Drop Rows</option>
              <option value="zscore_clip">Z-Score Clip</option>
              <option value="none">None (Keep Raw)</option>
            </select>
          </div>
          <div>
            <label className="label-text">Categorical Encoding</label>
            <select className="input-field" value={form.categorical_encoding} onChange={(e) => setForm({ ...form, categorical_encoding: e.target.value })}>
              <option value="label">Label Encoding</option>
              <option value="onehot">One-Hot Encoding</option>
              <option value="drop">Drop Categoricals</option>
            </select>
          </div>
          <div>
            <label className="label-text">Feature Scaler</label>
            <select className="input-field" value={form.scaler} onChange={(e) => setForm({ ...form, scaler: e.target.value })}>
              <option value="standard">StandardScaler (Z-Score)</option>
              <option value="minmax">MinMaxScaler (0–1)</option>
              <option value="robust">RobustScaler (IQR)</option>
              <option value="none">None</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6 border-t border-slate-800/80 pt-4 text-xs">
          <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
            <input type="checkbox" checked={form.remove_duplicates} onChange={(e) => setForm({ ...form, remove_duplicates: e.target.checked })} className="accent-sky-500" />
            Remove Duplicate Rows
          </label>
          <div className="flex items-center gap-2">
            <span className="text-slate-400">Outlier Multiplier:</span>
            <input type="number" step="0.1" min="0.5" max="5" value={form.outlier_threshold} onChange={(e) => setForm({ ...form, outlier_threshold: Number(e.target.value) })} className="input-field w-20 py-1 font-mono text-xs" />
          </div>
          <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
            <input type="checkbox" checked={form.use_pca} onChange={(e) => setForm({ ...form, use_pca: e.target.checked })} className="accent-violet-500" />
            Apply PCA for Clustering
          </label>
          {form.use_pca && (
            <div className="flex items-center gap-2">
              <span className="text-slate-400">Components:</span>
              <input type="number" min={2} max={10} value={form.pca_components} onChange={(e) => setForm({ ...form, pca_components: Number(e.target.value) })} className="input-field w-16 py-1 font-mono text-xs" />
            </div>
          )}
        </div>
      </div>

      {/* Before / After Impact Summary */}
      {prep && (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
            <div className="glass-card p-4">
              <div className="text-[11px] uppercase text-slate-400">Rows</div>
              <div className="mt-1 flex items-center gap-1.5 font-mono text-lg font-bold text-white">
                {prep.raw_rows} <ArrowRight className="h-3.5 w-3.5 text-slate-500" /> <span className="text-emerald-400">{prep.clean_rows}</span>
              </div>
            </div>
            <div className="glass-card p-4">
              <div className="text-[11px] uppercase text-slate-400">Missing Values</div>
              <div className="mt-1 flex items-center gap-1.5 font-mono text-lg font-bold text-white">
                {prep.raw_missing} <ArrowRight className="h-3.5 w-3.5 text-slate-500" /> <span className="text-emerald-400">{prep.clean_missing}</span>
              </div>
            </div>
            <div className="glass-card p-4">
              <div className="text-[11px] uppercase text-slate-400">Duplicates Removed</div>
              <div className="mt-1 font-mono text-lg font-bold text-sky-400">{prep.duplicates_removed}</div>
            </div>
            <div className="glass-card p-4">
              <div className="text-[11px] uppercase text-slate-400">Outliers Handled</div>
              <div className="mt-1 font-mono text-lg font-bold text-pink-400">{prep.outliers_handled}</div>
            </div>
            <div className="glass-card p-4">
              <div className="text-[11px] uppercase text-slate-400">Model Dimensions</div>
              <div className="mt-1 font-mono text-lg font-bold text-violet-400">
                {prep.feature_count_after} {prep.config?.use_pca ? `(PCA ${prep.pca_total_variance}%)` : 'cols'}
              </div>
            </div>
          </div>

          {/* Before vs After Table + Correlation Heatmap */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <div className="glass-card p-5">
              <h2 className="text-base font-semibold text-white mb-1 flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-sky-400" /> Before vs After Statistics
              </h2>
              <p className="text-xs text-slate-400 mb-4">Distribution shift after cleaning &amp; outlier treatment</p>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] uppercase text-slate-500">
                      <th className="py-2 pr-2">Feature</th>
                      <th className="py-2 pr-2">Range (Before → After)</th>
                      <th className="py-2 pr-2">Outliers</th>
                      <th className="py-2">Missing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {prep.before_stats.map((b, i) => {
                      const a = prep.after_stats[i] || b;
                      return (
                        <tr key={b.feature}>
                          <td className="py-2.5 pr-2 font-medium text-slate-200">{b.feature}</td>
                          <td className="py-2.5 pr-2 font-mono text-[11px] text-slate-400">
                            [{b.min}, {b.max}] → <span className="text-sky-300">[{a.min}, {a.max}]</span>
                          </td>
                          <td className="py-2.5 pr-2 font-mono text-[11px]">
                            <span className="text-slate-400">{b.outliers}</span> → <span className="text-emerald-400">{a.outliers}</span>
                          </td>
                          <td className="py-2.5 font-mono text-[11px]">
                            <span className="text-slate-400">{b.missing}</span> → <span className="text-emerald-400">{a.missing}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="glass-card p-5">
              <h2 className="text-base font-semibold text-white mb-1">Feature Correlation Heatmap</h2>
              <p className="text-xs text-slate-400 mb-4">Pearson correlation matrix across encoded model features</p>
              <HeatmapTable
                rowLabels={prep.correlation?.labels || []}
                colLabels={prep.correlation?.labels || []}
                matrix={prep.correlation?.matrix || []}
                mode="correlation"
              />
            </div>
          </div>

          {/* Scaled Matrix Preview */}
          <div className="glass-card p-5">
            <h2 className="text-base font-semibold text-white mb-1">Scaled Model Matrix Preview</h2>
            <p className="text-xs text-slate-400 mb-4">First 15 rows passed directly to K-Means and Hierarchical clustering engines</p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] text-slate-500">
                    <th className="py-2 pr-3">#</th>
                    {prep.scaled_preview?.[0]?.CustomerID && <th className="py-2 pr-3">CustomerID</th>}
                    {(prep.preview_columns || []).map((c) => (
                      <th key={c} className="whitespace-nowrap py-2 pr-3">{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {(prep.scaled_preview || []).map((row) => (
                    <tr key={row._row} className="hover:bg-slate-800/30">
                      <td className="py-1.5 pr-3 text-slate-500">{row._row}</td>
                      {row.CustomerID && <td className="py-1.5 pr-3 text-sky-300">{row.CustomerID}</td>}
                      {(prep.preview_columns || []).map((c) => (
                        <td key={c} className="py-1.5 pr-3 text-slate-300">{row[c]}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
