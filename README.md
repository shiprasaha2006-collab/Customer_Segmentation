# Customer Segmentation Using K-Means and Hierarchical Clustering

A full-stack unsupervised Machine Learning web application for retail customer analytics, powered by **React + Vite + Tailwind CSS + Recharts + Framer Motion**, **FastAPI**, **Pandas / NumPy / Scikit-learn / SciPy / Matplotlib / Seaborn**, and **SQLite**.

## Features (9 Workspace Modules)

1. **Dashboard** — Animated KPI counters (Total Customers, Clusters, Avg Annual Income, Avg Spending Score, Avg Purchase Frequency), Income vs Spending Score cluster scatter plot, Cluster Distribution donut chart, Customer Distribution histogram, Segmentation Overview personas, Quick Actions, and Recent Analysis History.
2. **Customer Dataset** — Drag-and-drop CSV upload, SQLite multi-dataset management, synthetic cohort generator (with optional missing values & outliers), column schema quality diagnostics, and searchable/sortable customer table with cluster label filters.
3. **Data Preprocessing** — Feature selection, missing value imputation (median/mean/mode/drop), duplicate removal, outlier treatment (IQR clip/drop, Z-score clip), categorical encoding (label/one-hot), scaling (StandardScaler, MinMaxScaler, RobustScaler), optional PCA, before/after comparison, correlation heatmap, and scaled matrix preview.
4. **K-Means Clustering** — K slider (2–10), Auto-Optimal K, init (`k-means++` / `random`), `n_init`, `max_iter`, `random_state`, Elbow (WCSS) + Silhouette sweep, interactive scatter with centroids & PCA axis switcher, per-cluster silhouette bar chart, centroid matrix (original/scaled), radar fingerprints, and high-res Matplotlib figures.
5. **Hierarchical Clustering** — Ward / Complete / Average / Single linkage, Euclidean / Manhattan / Cosine metrics, Cophenetic correlation coefficient, interactive SVG dendrogram with synced cut-line & hover merge nodes, server-rendered SciPy/Matplotlib dendrogram toggle, merge distance scree chart, K-sweep, and scatter view.
6. **Algorithm Comparison** — Side-by-side K-Means vs Hierarchical benchmark on identical preprocessed data, automated winner recommendation, internal validity metrics, external agreement indices (ARI, NMI, V-Measure, Fowlkes-Mallows), interactive contingency/overlap heatmap, and dual scatter plots.
7. **Customer Insights** — Executive revenue strip, dynamically profiled business personas with churn risk/priority tiers, category/channel affinity, marketing playbooks, revenue bar chart, behavioral radar chart, and a live single-customer **Segment Predictor**.
8. **Reports & Export** — Download segmented CSV, JSON report, standalone printable HTML/PDF executive report (with embedded charts), and a ZIP bundle of all 6 high-res Matplotlib/Seaborn dark-theme PNGs, plus the SQLite run history archive.
9. **About Project** — Pipeline overview, mathematical formulations, evaluation metrics guide, and tech stack reference.

## Project Structure

```text
CUS_SEG/
├── README.md
├── start.ps1
├── sample_data/
│   └── retail_customers.csv
├── backend/
│   ├── requirements.txt
│   ├── data/                  # SQLite database (auto-created)
│   └── app/
│       ├── __init__.py
│       ├── main.py            # FastAPI server & API routes
│       ├── db.py              # SQLite persistence layer
│       ├── schemas.py         # Pydantic request models
│       ├── sample_generator.py# Synthetic retail dataset generator
│       ├── preprocessing.py   # Cleaning, encoding, scaling, PCA
│       ├── clustering.py      # K-Means, Hierarchical, comparison
│       ├── insights.py        # Business personas & live predictor
│       ├── charts.py          # 6 Matplotlib/Seaborn dark-theme PNGs
│       └── exporter.py        # CSV, JSON, HTML/PDF report, ZIP bundle
└── frontend/
    ├── package.json
    ├── vite.config.js
    ├── tailwind.config.js
    ├── postcss.config.js
    ├── index.html
    └── src/
        ├── main.jsx
        ├── index.css
        ├── App.jsx
        ├── api/client.js
        ├── components/        # Sidebar, KpiCard, ChartTooltip, DendrogramSvg, HeatmapTable
        └── pages/             # 9 Workspace Modules
```

## Quick Start

### Option A: One-Click Launcher (Windows)
```powershell
cd "c:\Users\mysel\OneDrive\Desktop\CUS_SEG"
.\start.ps1
```

### Option B: Manual Start

#### 1. Run Backend (FastAPI + ML Engine)
```powershell
cd "c:\Users\mysel\OneDrive\Desktop\CUS_SEG\backend"
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
API docs: `http://127.0.0.1:8000/docs`

#### 2. Run Frontend (React + Vite)
> Requires Node.js LTS (`winget install OpenJS.NodeJS.LTS`).
```powershell
cd "c:\Users\mysel\OneDrive\Desktop\CUS_SEG\frontend"
npm.cmd install
npm.cmd run dev
```
App UI: `http://localhost:5173`
