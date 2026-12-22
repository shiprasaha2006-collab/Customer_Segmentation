"""FastAPI application for Customer Segmentation Using K-Means and Hierarchical Clustering."""
from __future__ import annotations

import io
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Optional

import numpy as np
import pandas as pd
from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

from . import db
from .charts import (
    bytes_to_data_uri,
    generate_all_charts,
    render_correlation_heatmap,
    render_hierarchical_dendrogram,
    render_kmeans_elbow_silhouette,
    render_kmeans_scatter_centroids,
)
from .clustering import run_comparison, run_hierarchical, run_kmeans
from .exporter import (
    build_charts_zip_bytes,
    build_html_report_bytes,
    build_json_report_bytes,
    build_segmented_csv_bytes,
)
from .insights import build_customer_insights, predict_customer_segment
from .preprocessing import (
    PreprocessArtifacts,
    compute_dataset_diagnostics,
    get_default_features,
    run_preprocessing,
)
from .sample_generator import generate_retail_cohort
from .schemas import (
    CompareRequest,
    GenerateDatasetRequest,
    HierarchicalRequest,
    KMeansRequest,
    PredictCustomerRequest,
    PreprocessRequest,
)


class WorkspaceState:
    """In-memory active ML artifacts synced with SQLite datasets and run history."""

    def __init__(self) -> None:
        self.active_dataset_id: Optional[int] = None
        self.active_dataset_name: str = ""
        self.raw_df: Optional[pd.DataFrame] = None
        self.diagnostics: Optional[dict[str, Any]] = None
        self.artifacts: Optional[PreprocessArtifacts] = None
        self.km_res: Optional[dict[str, Any]] = None
        self.km_model: Any = None
        self.km_labels: Optional[np.ndarray] = None
        self.hc_res: Optional[dict[str, Any]] = None
        self.hc_labels: Optional[np.ndarray] = None
        self.hc_linkage: Optional[np.ndarray] = None
        self.comparison: Optional[dict[str, Any]] = None
        self.insights_km: Optional[dict[str, Any]] = None
        self.insights_hc: Optional[dict[str, Any]] = None
        self.charts_cache: dict[str, bytes] = {}

    def invalidate_charts(self) -> None:
        self.charts_cache = {}

    def load_dataset(self, dataset_id: int, run_pipeline: bool = True) -> None:
        rec = db.get_dataset(dataset_id)
        if not rec:
            raise HTTPException(status_code=404, detail="Dataset not found.")
        df = pd.read_csv(io.StringIO(rec["csv_content"]))
        self.active_dataset_id = rec["id"]
        self.active_dataset_name = rec["name"]
        self.raw_df = df
        self.diagnostics = compute_dataset_diagnostics(df)
        db.set_state("active_dataset_id", dataset_id)
        self.invalidate_charts()
        if run_pipeline:
            default_cfg = {
                "selected_features": get_default_features(df),
                "missing_strategy": "median",
                "remove_duplicates": True,
                "outlier_strategy": "iqr_clip",
                "outlier_threshold": 1.5,
                "categorical_encoding": "label",
                "scaler": "standard",
                "use_pca": False,
                "pca_components": 2,
            }
            self.run_full_pipeline(default_cfg, k=5, log_runs=False)

    def run_full_pipeline(
        self,
        prep_cfg: dict[str, Any],
        k: int = 5,
        log_runs: bool = False,
    ) -> None:
        if self.raw_df is None or self.active_dataset_id is None:
            raise HTTPException(status_code=400, detail="No active dataset loaded.")
        self.artifacts = run_preprocessing(self.raw_df, prep_cfg)
        self.comparison, self.km_res, self.hc_res, self.km_labels, self.hc_labels, self.km_model, self.hc_linkage = (
            run_comparison(self.artifacts, k=k)
        )
        self.insights_km = build_customer_insights(self.artifacts, self.km_labels, algorithm="kmeans")
        self.insights_hc = build_customer_insights(self.artifacts, self.hc_labels, algorithm="hierarchical")
        self.invalidate_charts()

        if log_runs:
            db.record_run(
                self.active_dataset_id,
                self.active_dataset_name,
                "kmeans",
                self.km_res["k"],
                self.km_res["metrics"]["silhouette"],
                self.km_res["metrics"]["davies_bouldin"],
                self.km_res["metrics"]["calinski_harabasz"],
                self.km_res["params"],
                {"inertia": self.km_res["metrics"]["inertia"]},
            )
            db.record_run(
                self.active_dataset_id,
                self.active_dataset_name,
                "hierarchical",
                self.hc_res["k"],
                self.hc_res["metrics"]["silhouette"],
                self.hc_res["metrics"]["davies_bouldin"],
                self.hc_res["metrics"]["calinski_harabasz"],
                self.hc_res["params"],
                {"cophenetic": self.hc_res["metrics"]["cophenetic_correlation"]},
            )

    def ensure_charts(self) -> dict[str, bytes]:
        if not self.charts_cache and self.artifacts and self.km_res and self.hc_res and self.comparison and self.insights_km:
            self.charts_cache = generate_all_charts(
                self.artifacts,
                self.km_res,
                self.hc_res,
                self.km_labels,
                self.hc_labels,
                self.hc_linkage,
                self.comparison,
                self.insights_km,
            )
        return self.charts_cache


state = WorkspaceState()


def _seed_initial_data() -> None:
    db.init_db()
    existing = db.list_datasets()
    sample_csv_path = Path(__file__).resolve().parent.parent.parent / "sample_data" / "retail_customers.csv"

    if not existing:
        df = generate_retail_cohort(n_samples=300, n_segments=5, seed=42, missing_rate=0.0, outlier_rate=0.0)
        csv_text = df.to_csv(index=False)
        sample_csv_path.parent.mkdir(parents=True, exist_ok=True)
        sample_csv_path.write_text(csv_text, encoding="utf-8")
        ds_id = db.create_dataset(
            name="Retail Mall Customers (300 Cohort)",
            csv_content=csv_text,
            row_count=len(df),
            col_count=len(df.columns),
            columns=list(df.columns),
            source="seeded",
        )
        state.load_dataset(ds_id, run_pipeline=True)
        # Record baseline runs so Dashboard & Reports history start populated
        if state.km_res and state.hc_res:
            db.record_run(
                ds_id,
                state.active_dataset_name,
                "kmeans",
                state.km_res["k"],
                state.km_res["metrics"]["silhouette"],
                state.km_res["metrics"]["davies_bouldin"],
                state.km_res["metrics"]["calinski_harabasz"],
                state.km_res["params"],
                {"inertia": state.km_res["metrics"]["inertia"], "note": "Baseline seed run"},
            )
            db.record_run(
                ds_id,
                state.active_dataset_name,
                "hierarchical",
                state.hc_res["k"],
                state.hc_res["metrics"]["silhouette"],
                state.hc_res["metrics"]["davies_bouldin"],
                state.hc_res["metrics"]["calinski_harabasz"],
                state.hc_res["params"],
                {"cophenetic": state.hc_res["metrics"]["cophenetic_correlation"], "note": "Baseline seed run"},
            )
    else:
        saved_id = db.get_state("active_dataset_id")
        valid_ids = [d["id"] for d in existing]
        target_id = saved_id if saved_id in valid_ids else valid_ids[0]
        state.load_dataset(target_id, run_pipeline=True)


@asynccontextmanager
async def lifespan(app: FastAPI):
    _seed_initial_data()
    yield


app = FastAPI(
    title="Customer Segmentation Studio API",
    description="Unsupervised ML backend supporting K-Means, Hierarchical Clustering, PCA, Persona Insights, and Reports.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _require_ready() -> None:
    if state.artifacts is None or state.km_res is None or state.hc_res is None:
        _seed_initial_data()


def _build_histogram(series: pd.Series, bins: int = 10) -> list[dict[str, Any]]:
    clean = pd.to_numeric(series, errors="coerce").dropna()
    if clean.empty:
        return []
    counts, edges = np.histogram(clean, bins=bins)
    out = []
    for i in range(len(counts)):
        out.append(
            {
                "range": f"{edges[i]:.0f}–{edges[i+1]:.0f}",
                "count": int(counts[i]),
                "start": round(float(edges[i]), 1),
                "end": round(float(edges[i + 1]), 1),
            }
        )
    return out


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "active_dataset_id": state.active_dataset_id,
        "active_dataset_name": state.active_dataset_name,
        "rows": len(state.raw_df) if state.raw_df is not None else 0,
    }


@app.get("/api/dashboard")
def get_dashboard() -> dict[str, Any]:
    _require_ready()
    df = state.artifacts.cleaned_df
    avg_income = round(float(pd.to_numeric(df["Annual Income (k$)"], errors="coerce").mean()), 1) if "Annual Income (k$)" in df.columns else 0.0
    avg_spend = round(float(pd.to_numeric(df["Spending Score (1-100)"], errors="coerce").mean()), 1) if "Spending Score (1-100)" in df.columns else 0.0
    avg_freq = round(float(pd.to_numeric(df["Purchase Frequency"], errors="coerce").mean()), 1) if "Purchase Frequency" in df.columns else 0.0

    # Histogram of primary spending/income distribution
    hist_col = "Spending Score (1-100)" if "Spending Score (1-100)" in df.columns else state.artifacts.numeric_features[0]
    income_hist_col = "Annual Income (k$)" if "Annual Income (k$)" in df.columns else hist_col

    return {
        "active_dataset": {
            "id": state.active_dataset_id,
            "name": state.active_dataset_name,
            "row_count": len(state.raw_df),
            "clean_rows": len(df),
            "col_count": len(state.raw_df.columns),
        },
        "kpis": {
            "total_customers": int(len(df)),
            "clusters": int(state.km_res["k"]),
            "avg_income": avg_income,
            "avg_spending": avg_spend,
            "avg_frequency": avg_freq,
            "silhouette": state.km_res["metrics"]["silhouette"],
        },
        "scatter_points": state.km_res["scatter_points"],
        "centroids_plot": state.km_res["centroids_plot"],
        "available_axes": state.km_res["available_axes"],
        "distribution": state.km_res["distribution"],
        "histograms": {
            "spending": {"label": hist_col, "bins": _build_histogram(df[hist_col], bins=10)},
            "income": {"label": income_hist_col, "bins": _build_histogram(df[income_hist_col], bins=10)},
        },
        "personas": state.insights_km["personas"],
        "comparison_winner": state.comparison["winner"],
        "recent_runs": db.list_runs(limit=8),
    }


@app.get("/api/state")
def get_full_state() -> dict[str, Any]:
    _require_ready()
    return {
        "active_dataset_id": state.active_dataset_id,
        "active_dataset_name": state.active_dataset_name,
        "datasets": db.list_datasets(),
        "diagnostics": state.diagnostics,
        "preprocessing": state.artifacts.summary,
        "kmeans": state.km_res,
        "hierarchical": state.hc_res,
        "comparison": state.comparison,
        "insights": state.insights_km,
        "recent_runs": db.list_runs(limit=25),
    }


@app.get("/api/datasets")
def list_all_datasets() -> dict[str, Any]:
    return {
        "active_dataset_id": state.active_dataset_id,
        "datasets": db.list_datasets(),
    }


@app.post("/api/datasets/upload")
async def upload_dataset(file: UploadFile = File(...)) -> dict[str, Any]:
    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only CSV files are supported.")
    raw_bytes = await file.read()
    try:
        text = raw_bytes.decode("utf-8-sig")
        df = pd.read_csv(io.StringIO(text))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to parse CSV: {exc}")

    if len(df) < 10:
        raise HTTPException(status_code=400, detail="Dataset must contain at least 10 rows.")
    if len(df.columns) < 2:
        raise HTTPException(status_code=400, detail="Dataset must contain at least 2 columns.")

    clean_name = Path(file.filename).stem.replace("_", " ").replace("-", " ").title()
    ds_id = db.create_dataset(
        name=clean_name,
        csv_content=text,
        row_count=len(df),
        col_count=len(df.columns),
        columns=list(df.columns),
        source="upload",
    )
    state.load_dataset(ds_id, run_pipeline=True)
    return {
        "dataset_id": ds_id,
        "name": clean_name,
        "diagnostics": state.diagnostics,
        "datasets": db.list_datasets(),
    }


@app.post("/api/datasets/generate")
def generate_dataset(req: GenerateDatasetRequest) -> dict[str, Any]:
    df = generate_retail_cohort(
        n_samples=req.n_samples,
        n_segments=req.n_segments,
        seed=req.seed,
        missing_rate=req.missing_rate,
        outlier_rate=req.outlier_rate,
        include_duplicates=req.include_duplicates,
    )
    csv_text = df.to_csv(index=False)
    ds_id = db.create_dataset(
        name=req.name,
        csv_content=csv_text,
        row_count=len(df),
        col_count=len(df.columns),
        columns=list(df.columns),
        source="synthetic",
    )
    if req.activate:
        state.load_dataset(ds_id, run_pipeline=True)
    return {
        "dataset_id": ds_id,
        "name": req.name,
        "diagnostics": state.diagnostics if req.activate else compute_dataset_diagnostics(df),
        "datasets": db.list_datasets(),
    }


@app.post("/api/datasets/{dataset_id}/activate")
def activate_dataset(dataset_id: int) -> dict[str, Any]:
    state.load_dataset(dataset_id, run_pipeline=True)
    return {
        "active_dataset_id": state.active_dataset_id,
        "active_dataset_name": state.active_dataset_name,
        "diagnostics": state.diagnostics,
        "preprocessing": state.artifacts.summary,
    }


@app.delete("/api/datasets/{dataset_id}")
def remove_dataset(dataset_id: int) -> dict[str, Any]:
    datasets = db.list_datasets()
    if len(datasets) <= 1:
        raise HTTPException(status_code=400, detail="Cannot delete the only remaining dataset.")
    deleted = db.delete_dataset(dataset_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    if state.active_dataset_id == dataset_id:
        remaining = db.list_datasets()
        state.load_dataset(remaining[0]["id"], run_pipeline=True)
    return {"deleted": True, "active_dataset_id": state.active_dataset_id, "datasets": db.list_datasets()}


@app.get("/api/datasets/{dataset_id}/diagnostics")
def dataset_diagnostics(dataset_id: int) -> dict[str, Any]:
    rec = db.get_dataset(dataset_id)
    if not rec:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    df = pd.read_csv(io.StringIO(rec["csv_content"]))
    return compute_dataset_diagnostics(df)


@app.get("/api/datasets/{dataset_id}/table")
def dataset_table(
    dataset_id: int,
    search: str = Query(default=""),
    cluster: Optional[str] = Query(default=None),
    sort_by: Optional[str] = Query(default=None),
    sort_dir: str = Query(default="asc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=5, le=200),
) -> dict[str, Any]:
    rec = db.get_dataset(dataset_id)
    if not rec:
        raise HTTPException(status_code=404, detail="Dataset not found.")

    is_active = dataset_id == state.active_dataset_id and state.artifacts is not None and state.km_labels is not None
    if is_active and len(state.artifacts.cleaned_df) == len(state.km_labels):
        df = state.artifacts.cleaned_df.copy()
        df["Cluster"] = [f"Cluster {int(c)}" for c in state.km_labels]
        persona_map = {p["cluster"]: p["name"] for p in (state.insights_km or {}).get("personas", [])}
        df["Persona"] = [persona_map.get(int(c), f"Cluster {int(c)}") for c in state.km_labels]
        available_clusters = sorted(df["Cluster"].unique().tolist())
    else:
        df = pd.read_csv(io.StringIO(rec["csv_content"]))
        available_clusters = []

    if cluster and cluster != "all" and "Cluster" in df.columns:
        df = df[df["Cluster"] == cluster]

    if search.strip():
        q = search.strip().lower()
        mask = df.astype(str).apply(lambda col: col.str.lower().str.contains(q, na=False)).any(axis=1)
        df = df[mask]

    if sort_by and sort_by in df.columns:
        ascending = sort_dir.lower() != "desc"
        df = df.sort_values(by=sort_by, ascending=ascending, na_position="last")

    total = int(len(df))
    start = (page - 1) * page_size
    end = start + page_size
    slice_df = df.iloc[start:end]

    rows = []
    for _, row in slice_df.iterrows():
        obj = {}
        for col in slice_df.columns:
            val = row[col]
            if pd.isna(val):
                obj[col] = None
            elif isinstance(val, (np.floating, float)):
                obj[col] = round(float(val), 2)
            elif isinstance(val, (np.integer, int)):
                obj[col] = int(val)
            else:
                obj[col] = str(val)
        rows.append(obj)

    return {
        "dataset_id": dataset_id,
        "columns": list(df.columns),
        "available_clusters": available_clusters,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
        "rows": rows,
    }


@app.post("/api/preprocess")
def apply_preprocessing(req: PreprocessRequest) -> dict[str, Any]:
    _require_ready()
    current_k = state.km_res["k"] if state.km_res else 5
    try:
        state.run_full_pipeline(req.model_dump(), k=current_k, log_runs=False)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Preprocessing failed: {exc}")
    return {
        "preprocessing": state.artifacts.summary,
        "kmeans_metrics": state.km_res["metrics"],
        "hierarchical_metrics": state.hc_res["metrics"],
    }


@app.post("/api/cluster/kmeans")
def cluster_kmeans(req: KMeansRequest) -> dict[str, Any]:
    _require_ready()
    try:
        state.km_res, state.km_model, state.km_labels = run_kmeans(
            state.artifacts,
            k=req.k,
            auto_k=req.auto_k,
            k_min=req.k_min,
            k_max=req.k_max,
            init=req.init,
            n_init=req.n_init,
            max_iter=req.max_iter,
            random_state=req.random_state,
        )
        state.insights_km = build_customer_insights(state.artifacts, state.km_labels, algorithm="kmeans")
        # Keep comparison synced on current K
        if state.hc_res is not None:
            comp, _, _, _, _, _, _ = run_comparison(
                state.artifacts,
                k=state.km_res["k"],
                kmeans_init=req.init,
                n_init=req.n_init,
                max_iter=req.max_iter,
                random_state=req.random_state,
                linkage_method=state.hc_res["params"]["linkage"],
                metric=state.hc_res["params"]["metric"],
            )
            state.comparison = comp
        state.invalidate_charts()
        db.record_run(
            state.active_dataset_id,
            state.active_dataset_name,
            "kmeans",
            state.km_res["k"],
            state.km_res["metrics"]["silhouette"],
            state.km_res["metrics"]["davies_bouldin"],
            state.km_res["metrics"]["calinski_harabasz"],
            state.km_res["params"],
            {"inertia": state.km_res["metrics"]["inertia"], "auto_k": req.auto_k},
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"K-Means clustering failed: {exc}")
    return state.km_res


@app.post("/api/cluster/hierarchical")
def cluster_hierarchical(req: HierarchicalRequest) -> dict[str, Any]:
    _require_ready()
    try:
        state.hc_res, state.hc_labels, state.hc_linkage = run_hierarchical(
            state.artifacts,
            k=req.k,
            linkage_method=req.linkage,
            metric=req.metric,
            k_min=req.k_min,
            k_max=req.k_max,
        )
        state.insights_hc = build_customer_insights(state.artifacts, state.hc_labels, algorithm="hierarchical")
        state.invalidate_charts()
        db.record_run(
            state.active_dataset_id,
            state.active_dataset_name,
            "hierarchical",
            state.hc_res["k"],
            state.hc_res["metrics"]["silhouette"],
            state.hc_res["metrics"]["davies_bouldin"],
            state.hc_res["metrics"]["calinski_harabasz"],
            state.hc_res["params"],
            {"cophenetic": state.hc_res["metrics"]["cophenetic_correlation"]},
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Hierarchical clustering failed: {exc}")
    return state.hc_res


@app.post("/api/cluster/compare")
def cluster_compare(req: CompareRequest) -> dict[str, Any]:
    _require_ready()
    try:
        (
            state.comparison,
            state.km_res,
            state.hc_res,
            state.km_labels,
            state.hc_labels,
            state.km_model,
            state.hc_linkage,
        ) = run_comparison(
            state.artifacts,
            k=req.k,
            kmeans_init=req.kmeans_init,
            n_init=req.n_init,
            max_iter=req.max_iter,
            random_state=req.random_state,
            linkage_method=req.linkage,
            metric=req.metric,
        )
        state.insights_km = build_customer_insights(state.artifacts, state.km_labels, algorithm="kmeans")
        state.insights_hc = build_customer_insights(state.artifacts, state.hc_labels, algorithm="hierarchical")
        state.invalidate_charts()
        db.record_run(
            state.active_dataset_id,
            state.active_dataset_name,
            "comparison",
            req.k,
            state.km_res["metrics"]["silhouette"],
            state.km_res["metrics"]["davies_bouldin"],
            state.km_res["metrics"]["calinski_harabasz"],
            {"linkage": req.linkage, "metric": req.metric, "kmeans_init": req.kmeans_init},
            {"winner": state.comparison["winner"], "ari": state.comparison["agreement_metrics"]["ari"]},
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Comparison failed: {exc}")
    return state.comparison


@app.get("/api/insights")
def get_insights(algorithm: str = Query(default="kmeans")) -> dict[str, Any]:
    _require_ready()
    if algorithm == "hierarchical" and state.insights_hc:
        return state.insights_hc
    return state.insights_km


@app.post("/api/predict")
def predict_segment(req: PredictCustomerRequest) -> dict[str, Any]:
    _require_ready()
    if req.algorithm == "hierarchical":
        return predict_customer_segment(
            state.artifacts,
            req.features,
            state.hc_labels,
            state.insights_hc or state.insights_km,
            algorithm="hierarchical",
        )
    return predict_customer_segment(
        state.artifacts,
        req.features,
        state.km_labels,
        state.insights_km,
        algorithm="kmeans",
        kmeans_model=state.km_model,
    )


@app.get("/api/charts")
def list_charts() -> dict[str, Any]:
    _require_ready()
    charts = state.ensure_charts()
    return {
        "charts": [
            {"name": name, "data_uri": bytes_to_data_uri(png), "size_bytes": len(png)}
            for name, png in charts.items()
        ]
    }


@app.get("/api/charts/{chart_name}")
def get_chart_image(chart_name: str) -> Response:
    _require_ready()
    if chart_name == "elbow":
        png = render_kmeans_elbow_silhouette(state.km_res)
    elif chart_name == "scatter":
        png = render_kmeans_scatter_centroids(state.artifacts, state.km_labels, state.km_res)
    elif chart_name == "dendrogram":
        png = render_hierarchical_dendrogram(state.hc_linkage, state.hc_res)
    elif chart_name == "correlation":
        png = render_correlation_heatmap(state.artifacts)
    else:
        charts = state.ensure_charts()
        if chart_name not in charts:
            raise HTTPException(status_code=404, detail="Chart not found.")
        png = charts[chart_name]
    return Response(content=png, media_type="image/png")


@app.get("/api/export/csv")
def export_csv() -> Response:
    _require_ready()
    data = build_segmented_csv_bytes(state.artifacts, state.km_labels, state.hc_labels, state.insights_km)
    safe_name = state.active_dataset_name.lower().replace(" ", "_")[:40]
    return Response(
        content=data,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}_segmented.csv"'},
    )


@app.get("/api/export/json")
def export_json() -> Response:
    _require_ready()
    payload = {
        "dataset": {"id": state.active_dataset_id, "name": state.active_dataset_name},
        "preprocessing": state.artifacts.summary,
        "kmeans": {k: v for k, v in state.km_res.items() if k != "scatter_points"},
        "hierarchical": {k: v for k, v in state.hc_res.items() if k not in ("scatter_points", "dendrogram")},
        "comparison": {k: v for k, v in state.comparison.items() if k not in ("kmeans_scatter", "hierarchical_scatter")},
        "insights": state.insights_km,
    }
    data = build_json_report_bytes(payload)
    safe_name = state.active_dataset_name.lower().replace(" ", "_")[:40]
    return Response(
        content=data,
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}_report.json"'},
    )


@app.get("/api/export/html")
def export_html() -> Response:
    _require_ready()
    charts = state.ensure_charts()
    data = build_html_report_bytes(
        state.active_dataset_name,
        state.artifacts.summary,
        state.km_res,
        state.hc_res,
        state.comparison,
        state.insights_km,
        charts,
    )
    safe_name = state.active_dataset_name.lower().replace(" ", "_")[:40]
    return Response(
        content=data,
        media_type="text/html; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}_executive_report.html"'},
    )


@app.get("/api/export/charts-zip")
def export_charts_zip() -> Response:
    _require_ready()
    charts = state.ensure_charts()
    data = build_charts_zip_bytes(charts)
    safe_name = state.active_dataset_name.lower().replace(" ", "_")[:40]
    return Response(
        content=data,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}_charts_bundle.zip"'},
    )


@app.get("/api/runs")
def get_runs(limit: int = Query(default=50, ge=1, le=200)) -> dict[str, Any]:
    return {"runs": db.list_runs(limit=limit)}


@app.delete("/api/runs/{run_id}")
def delete_run(run_id: int) -> dict[str, Any]:
    if not db.delete_run(run_id):
        raise HTTPException(status_code=404, detail="Run not found.")
    return {"deleted": True}
