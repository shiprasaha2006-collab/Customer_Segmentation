import React from 'react';
import { Layers, BookOpen, Cpu, Sigma, CheckCircle2 } from 'lucide-react';

export default function AboutPage() {
  const steps = [
    { step: '01', title: 'Ingestion & SQLite Store', desc: 'Upload CSVs or synthesize retail cohorts with controlled noise. Stored persistently with schema diagnostics.' },
    { step: '02', title: 'Preprocessing & PCA', desc: 'Deduplication, median/mean/mode imputation, IQR/Z-score outlier handling, encoding, scaling, and optional PCA.' },
    { step: '03', title: 'K-Means Clustering', desc: 'Centroid-based partitioning minimizing within-cluster variance (WCSS) with k-means++ and auto-optimal K sweep.' },
    { step: '04', title: 'Hierarchical Agglomerative', desc: 'Bottom-up linkage tree (Ward, Complete, Average, Single) with Cophenetic validation & interactive dendrogram.' },
    { step: '05', title: 'Benchmarking & Personas', desc: 'Internal/external indices (ARI, NMI, V-Measure, FMI), business persona playbooks, live scoring & executive exports.' },
  ];

  const formulas = [
    {
      title: 'K-Means Objective (WCSS / Inertia)',
      eq: 'J = Σ_{k=1..K} Σ_{x ∈ C_k} || x - μ_k ||²',
      note: 'Iteratively assigns points to the nearest centroid μ_k and updates centroids to the cluster mean until convergence.',
    },
    {
      title: 'Silhouette Coefficient',
      eq: 's(i) = (b(i) - a(i)) / max(a(i), b(i))   ∈ [-1, +1]',
      note: 'Compares intra-cluster distance a(i) against nearest-cluster distance b(i). Higher values mean tighter, better-separated clusters.',
    },
    {
      title: 'Davies-Bouldin Index',
      eq: 'DB = (1/K) Σ_i max_{j ≠ i} ( (σ_i + σ_j) / d(μ_i, μ_j) )',
      note: 'Ratio of within-cluster scatter to between-cluster separation. Lower values indicate superior clustering.',
    },
    {
      title: 'Calinski-Harabasz Index',
      eq: 'CH = [ Tr(B_k) / (k - 1) ] / [ Tr(W_k) / (n - k) ]',
      note: 'Variance ratio criterion comparing between-cluster dispersion B_k to within-cluster dispersion W_k. Higher is better.',
    },
    {
      title: 'Ward Linkage Merge Distance',
      eq: 'Δ(A, B) = (|A|·|B|) / (|A| + |B|) · || μ_A - μ_B ||²',
      note: 'Merges the pair of clusters yielding the minimum increase in total within-cluster sum of squares (requires Euclidean metric).',
    },
    {
      title: 'Cophenetic Correlation Coefficient',
      eq: 'r = corr(D_original, D_dendrogram)',
      note: 'Measures how faithfully a hierarchical dendrogram preserves pairwise distances from the original feature space.',
    },
  ];

  const stack = [
    { area: 'Frontend UI', tech: 'React 18 + Vite + Tailwind CSS + Framer Motion + Lucide Icons' },
    { area: 'Interactive Charts', tech: 'Recharts + Custom Interactive SVG Dendrogram' },
    { area: 'Backend API', tech: 'FastAPI + Uvicorn + Pydantic v2' },
    { area: 'ML & Analytics', tech: 'Pandas + NumPy + Scikit-learn + SciPy' },
    { area: 'Static Figures', tech: 'Matplotlib + Seaborn (150 DPI dark theme PNG exports)' },
    { area: 'Persistence', tech: 'SQLite 3 (WAL mode) for datasets, runs & active state' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">About This Project</h1>
        <p className="mt-1 text-sm text-slate-400">
          Architecture overview, mathematical formulations, evaluation metrics guide, and full-stack technology reference.
        </p>
      </div>

      {/* Pipeline Overview */}
      <div className="glass-card p-5">
        <h2 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
          <Layers className="h-4 w-4 text-sky-400" /> End-to-End Unsupervised ML Pipeline
        </h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
          {steps.map((s) => (
            <div key={s.step} className="rounded-xl border border-slate-800 bg-surface-900/70 p-4">
              <div className="font-mono text-xs font-bold text-sky-400">STEP {s.step}</div>
              <div className="mt-1 text-sm font-semibold text-white">{s.title}</div>
              <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Mathematical Formulations */}
      <div className="glass-card p-5">
        <h2 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
          <Sigma className="h-4 w-4 text-violet-400" /> Mathematical Formulations &amp; Evaluation Metrics
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {formulas.map((f) => (
            <div key={f.title} className="rounded-xl border border-slate-800 bg-surface-900/70 p-4">
              <div className="text-sm font-semibold text-white">{f.title}</div>
              <div className="my-2 rounded-lg border border-slate-800 bg-surface-950 px-3 py-2 font-mono text-xs text-sky-300">
                {f.eq}
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">{f.note}</p>
            </div>
          ))}
        </div>
      </div>

      {/* External Agreement Guide & Tech Stack */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="glass-card p-5">
          <h2 className="text-base font-semibold text-white mb-3 flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-emerald-400" /> External Agreement Indices Guide
          </h2>
          <ul className="space-y-2.5 text-xs text-slate-300">
            {[
              ['Adjusted Rand Index (ARI)', '0 = random labeling, 1 = identical cluster assignments adjusted for chance.'],
              ['Normalized Mutual Information (NMI)', 'Information-theoretic overlap between two partitions scaled to [0, 1].'],
              ['V-Measure', 'Harmonic mean of cluster homogeneity and completeness across both models.'],
              ['Fowlkes-Mallows Index (FMI)', 'Geometric mean of pairwise precision and recall between cluster pairs.'],
            ].map(([k, v]) => (
              <li key={k} className="flex items-start gap-2 rounded-lg border border-slate-800/70 bg-surface-900/50 p-3">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 mt-0.5 shrink-0" />
                <div><strong className="text-white">{k}:</strong> <span className="text-slate-400">{v}</span></div>
              </li>
            ))}
          </ul>
        </div>

        <div className="glass-card p-5">
          <h2 className="text-base font-semibold text-white mb-3 flex items-center gap-2">
            <Cpu className="h-4 w-4 text-pink-400" /> Technology Stack
          </h2>
          <div className="divide-y divide-slate-800/70 text-xs">
            {stack.map((s) => (
              <div key={s.area} className="flex items-center justify-between gap-4 py-3">
                <span className="font-semibold text-slate-300 shrink-0">{s.area}</span>
                <span className="font-mono text-[11px] text-sky-300 text-right">{s.tech}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
