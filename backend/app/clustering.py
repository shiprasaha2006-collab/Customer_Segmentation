"""K-Means, Hierarchical Clustering, Dendrogram builder, and Algorithm Comparison."""
from __future__ import annotations

from typing import Any, Optional

import numpy as np
import pandas as pd
from scipy.cluster.hierarchy import cophenet, dendrogram, fcluster, linkage
from scipy.spatial.distance import pdist
from sklearn.cluster import AgglomerativeClustering, KMeans
from sklearn.metrics import (
    adjusted_rand_score,
    calinski_harabasz_score,
    davies_bouldin_score,
    fowlkes_mallows_score,
    normalized_mutual_info_score,
    silhouette_samples,
    silhouette_score,
    v_measure_score,
)

from .preprocessing import PreprocessArtifacts

CLUSTER_COLORS = [
    "#38bdf8",  # Sky
    "#a78bfa",  # Violet
    "#34d399",  # Emerald
    "#fbbf24",  # Amber
    "#f472b6",  # Pink
    "#fb923c",  # Orange
    "#2dd4bf",  # Teal
    "#818cf8",  # Indigo
    "#f87171",  # Rose
    "#a3e635",  # Lime
]


def _safe_metrics(X: np.ndarray, labels: np.ndarray) -> dict[str, float]:
    unique = np.unique(labels)
    if len(unique) < 2 or len(unique) >= len(X):
        return {"silhouette": 0.0, "davies_bouldin": 0.0, "calinski_harabasz": 0.0}
    sil = float(silhouette_score(X, labels))
    db = float(davies_bouldin_score(X, labels))
    ch = float(calinski_harabasz_score(X, labels))
    return {
        "silhouette": round(sil, 4),
        "davies_bouldin": round(db, 4),
        "calinski_harabasz": round(ch, 2),
    }


def _per_cluster_silhouette(X: np.ndarray, labels: np.ndarray) -> list[dict[str, Any]]:
    unique = sorted(int(u) for u in np.unique(labels))
    if len(unique) < 2:
        return []
    sample_vals = silhouette_samples(X, labels)
    overall = float(np.mean(sample_vals))
    result = []
    for c in unique:
        mask = labels == c
        vals = np.sort(sample_vals[mask])
        # Downsample evenly if huge cluster for smooth chart rendering
        if len(vals) > 40:
            idx = np.linspace(0, len(vals) - 1, 40).astype(int)
            sampled = vals[idx]
        else:
            sampled = vals
        result.append(
            {
                "cluster": c,
                "label": f"Cluster {c}",
                "color": CLUSTER_COLORS[c % len(CLUSTER_COLORS)],
                "count": int(mask.sum()),
                "mean_silhouette": round(float(np.mean(vals)), 4),
                "min_silhouette": round(float(np.min(vals)), 4),
                "max_silhouette": round(float(np.max(vals)), 4),
                "below_avg_pct": round(float(np.mean(vals < overall) * 100), 1),
                "samples": [round(float(v), 4) for v in sampled],
            }
        )
    return result


def _centroid_matrices(
    artifacts: PreprocessArtifacts,
    labels: np.ndarray,
    centers_model: Optional[np.ndarray] = None,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    """Return (original_centroids, scaled_centroids, radar_data)."""
    unique = sorted(int(u) for u in np.unique(labels))
    raw_cols = artifacts.numeric_features[:8]
    if not raw_cols:
        raw_cols = list(artifacts.encoded_feature_names[:8])

    original_centroids: list[dict[str, Any]] = []
    scaled_centroids: list[dict[str, Any]] = []

    for c in unique:
        mask = labels == c
        orig_row: dict[str, Any] = {
            "cluster": c,
            "label": f"Cluster {c}",
            "color": CLUSTER_COLORS[c % len(CLUSTER_COLORS)],
            "size": int(mask.sum()),
            "share_pct": round(float(mask.sum() / max(len(labels), 1) * 100), 1),
        }
        for col in raw_cols:
            if col in artifacts.cleaned_df.columns:
                orig_row[col] = round(float(pd.to_numeric(artifacts.cleaned_df.loc[mask, col], errors="coerce").mean()), 2)
            elif col in artifacts.encoded_df.columns:
                orig_row[col] = round(float(artifacts.encoded_df.loc[mask, col].mean()), 2)
        original_centroids.append(orig_row)

        scaled_row: dict[str, Any] = {
            "cluster": c,
            "label": f"Cluster {c}",
            "color": CLUSTER_COLORS[c % len(CLUSTER_COLORS)],
            "size": int(mask.sum()),
        }
        for j, feat in enumerate(artifacts.output_feature_names[:8]):
            if centers_model is not None and j < centers_model.shape[1]:
                scaled_row[feat] = round(float(centers_model[c, j]), 3)
            else:
                scaled_row[feat] = round(float(artifacts.X_model[mask, j].mean()), 3)
        scaled_centroids.append(scaled_row)

    # Radar fingerprints (normalized 0-100 across cluster means of key numeric features)
    radar_cols = raw_cols[:6]
    radar_data: list[dict[str, Any]] = []
    for col in radar_cols:
        col_vals = [float(row.get(col, 0.0)) for row in original_centroids]
        series = pd.to_numeric(artifacts.cleaned_df[col], errors="coerce").dropna() if col in artifacts.cleaned_df.columns else pd.Series(col_vals)
        g_min = float(series.min()) if not series.empty else min(col_vals, default=0.0)
        g_max = float(series.max()) if not series.empty else max(col_vals, default=1.0)
        span = g_max - g_min if g_max > g_min else 1.0
        short_name = col.replace(" (1-100)", "").replace(" (k$)", "").replace(" ($)", "").replace(" (Days)", "").replace(" (Months)", "")
        entry: dict[str, Any] = {"feature": short_name, "full_feature": col}
        for c_idx, c in enumerate(unique):
            entry[f"Cluster {c}"] = round(max(0.0, min(100.0, (col_vals[c_idx] - g_min) / span * 100.0)), 1)
        radar_data.append(entry)

    return original_centroids, scaled_centroids, radar_data


def _scatter_points(
    artifacts: PreprocessArtifacts,
    labels: np.ndarray,
    centers_model: Optional[np.ndarray] = None,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[str]]:
    """Build scatter point records supporting both PCA axes and original numeric axes."""
    df = artifacts.cleaned_df
    axis_cols = [c for c in artifacts.numeric_features if c in df.columns]
    # Guarantee standard income/spend appear first if available
    preferred = ["Annual Income (k$)", "Spending Score (1-100)", "Purchase Frequency", "Avg Order Value ($)", "Age", "Recency (Days)"]
    ordered_axes = [c for c in preferred if c in axis_cols] + [c for c in axis_cols if c not in preferred]
    available_axes = ordered_axes[:6] + ["PC1", "PC2"]
    if artifacts.pca_coords.shape[1] >= 3:
        available_axes.append("PC3")

    points = []
    for i in range(len(labels)):
        pt: dict[str, Any] = {
            "id": str(df.iloc[i]["CustomerID"]) if "CustomerID" in df.columns else f"ROW-{i + 1}",
            "cluster": int(labels[i]),
            "label": f"Cluster {int(labels[i])}",
            "color": CLUSTER_COLORS[int(labels[i]) % len(CLUSTER_COLORS)],
            "PC1": round(float(artifacts.pca_coords[i, 0]), 3),
            "PC2": round(float(artifacts.pca_coords[i, 1]), 3),
        }
        if artifacts.pca_coords.shape[1] >= 3:
            pt["PC3"] = round(float(artifacts.pca_coords[i, 2]), 3)
        for col in ordered_axes[:6]:
            v = pd.to_numeric(df.iloc[i][col], errors="coerce")
            pt[col] = round(float(v), 2) if not pd.isna(v) else 0.0
        for extra in ("Preferred Category", "Preferred Channel", "Gender"):
            if extra in df.columns:
                pt[extra] = str(df.iloc[i][extra])
        points.append(pt)

    # Centroids across all available axes
    unique = sorted(int(u) for u in np.unique(labels))
    centroids_plot = []
    for c in unique:
        mask = labels == c
        c_pt: dict[str, Any] = {
            "cluster": c,
            "label": f"Cluster {c}",
            "color": CLUSTER_COLORS[c % len(CLUSTER_COLORS)],
            "size": int(mask.sum()),
            "PC1": round(float(artifacts.pca_coords[mask, 0].mean()), 3),
            "PC2": round(float(artifacts.pca_coords[mask, 1].mean()), 3),
        }
        if artifacts.pca_coords.shape[1] >= 3:
            c_pt["PC3"] = round(float(artifacts.pca_coords[mask, 2].mean()), 3)
        for col in ordered_axes[:6]:
            c_pt[col] = round(float(pd.to_numeric(df.loc[mask, col], errors="coerce").mean()), 2)
        centroids_plot.append(c_pt)

    return points, centroids_plot, available_axes


def _distribution_stats(artifacts: PreprocessArtifacts, labels: np.ndarray) -> list[dict[str, Any]]:
    unique = sorted(int(u) for u in np.unique(labels))
    total = max(len(labels), 1)
    return [
        {
            "cluster": c,
            "label": f"Cluster {c}",
            "count": int(np.sum(labels == c)),
            "pct": round(float(np.sum(labels == c) / total * 100), 1),
            "color": CLUSTER_COLORS[c % len(CLUSTER_COLORS)],
        }
        for c in unique
    ]


def _detect_elbow_k(ks: list[int], inertias: list[float]) -> int:
    if len(ks) < 3:
        return ks[0]
    x = np.array(ks, dtype=float)
    y = np.array(inertias, dtype=float)
    x_norm = (x - x.min()) / max(x.max() - x.min(), 1e-9)
    y_norm = (y - y.min()) / max(y.max() - y.min(), 1e-9)
    # Distance to line joining first and last point
    p1 = np.array([x_norm[0], y_norm[0]])
    p2 = np.array([x_norm[-1], y_norm[-1]])
    vec = p2 - p1
    denom = max(float(np.linalg.norm(vec)), 1e-9)
    dists = [
        abs(float(vec[0] * (y_norm[i] - p1[1]) - vec[1] * (x_norm[i] - p1[0]))) / denom
        for i in range(len(ks))
    ]
    return int(ks[int(np.argmax(dists))])


def run_kmeans(
    artifacts: PreprocessArtifacts,
    k: int = 5,
    auto_k: bool = False,
    k_min: int = 2,
    k_max: int = 10,
    init: str = "k-means++",
    n_init: int = 15,
    max_iter: int = 300,
    random_state: int = 42,
) -> tuple[dict[str, Any], KMeans, np.ndarray]:
    X = artifacts.X_model
    max_allowed = max(2, min(k_max, len(X) - 1))
    min_allowed = max(2, min(k_min, max_allowed))

    sweep = []
    best_sil_k = min_allowed
    best_sil = -2.0
    for cand in range(min_allowed, max_allowed + 1):
        km_tmp = KMeans(n_clusters=cand, init=init, n_init=min(n_init, 10), max_iter=max_iter, random_state=random_state)
        lbl_tmp = km_tmp.fit_predict(X)
        m = _safe_metrics(X, lbl_tmp)
        sweep.append(
            {
                "k": cand,
                "inertia": round(float(km_tmp.inertia_), 2),
                "silhouette": m["silhouette"],
                "davies_bouldin": m["davies_bouldin"],
                "calinski_harabasz": m["calinski_harabasz"],
            }
        )
        if m["silhouette"] > best_sil:
            best_sil = m["silhouette"]
            best_sil_k = cand

    elbow_k = _detect_elbow_k([s["k"] for s in sweep], [s["inertia"] for s in sweep])
    chosen_k = best_sil_k if auto_k else max(2, min(int(k), len(X) - 1))

    model = KMeans(
        n_clusters=chosen_k,
        init=init,
        n_init=n_init,
        max_iter=max_iter,
        random_state=random_state,
    )
    labels = model.fit_predict(X)
    metrics = _safe_metrics(X, labels)
    metrics["inertia"] = round(float(model.inertia_), 2)
    metrics["n_iter"] = int(model.n_iter_)

    orig_centroids, scaled_centroids, radar_data = _centroid_matrices(artifacts, labels, model.cluster_centers_)
    points, centroids_plot, available_axes = _scatter_points(artifacts, labels, model.cluster_centers_)

    result = {
        "algorithm": "kmeans",
        "k": chosen_k,
        "optimal_k_silhouette": best_sil_k,
        "optimal_k_elbow": elbow_k,
        "auto_k_used": auto_k,
        "params": {
            "init": init,
            "n_init": n_init,
            "max_iter": max_iter,
            "random_state": random_state,
            "k_min": min_allowed,
            "k_max": max_allowed,
        },
        "metrics": metrics,
        "sweep": sweep,
        "distribution": _distribution_stats(artifacts, labels),
        "per_cluster_silhouette": _per_cluster_silhouette(X, labels),
        "centroids_original": orig_centroids,
        "centroids_scaled": scaled_centroids,
        "radar_data": radar_data,
        "scatter_points": points,
        "centroids_plot": centroids_plot,
        "available_axes": available_axes,
        "pca_explained": artifacts.pca_explained,
        "feature_names": artifacts.output_feature_names,
    }
    return result, model, labels


def _build_interactive_dendrogram(Z: np.ndarray, k: int, max_leaves: int = 30) -> dict[str, Any]:
    """Build a crisp truncated dendrogram tree structure with synced cut line for SVG rendering."""
    p = min(max_leaves, len(Z) + 1)
    ddata = dendrogram(Z, truncate_mode="lastp", p=p, no_plot=True, show_contracted=False)
    icoord = ddata["icoord"]
    dcoord = ddata["dcoord"]
    ivl = ddata["ivl"]
    leaves_count = len(ivl)

    max_dist = float(np.max(Z[:, 2])) if len(Z) > 0 else 1.0
    # Compute cut height between merge -(k) and -(k-1)
    if k <= 1:
        cut_height = max_dist * 1.05
    elif k <= len(Z):
        hi = float(Z[-k + 1, 2])
        lo = float(Z[-k, 2])
        cut_height = (hi + lo) / 2.0
    else:
        cut_height = float(Z[0, 2]) * 0.5

    # Assign colors to branches below cut_height
    links = []
    for idx, (xs, ys) in enumerate(zip(icoord, dcoord)):
        merge_h = float(ys[1])
        # Determine dominant x position for coloring
        mid_x = (xs[1] + xs[2]) / 2.0
        above_cut = merge_h > cut_height
        links.append(
            {
                "id": idx,
                "xs": [round(float(x), 2) for x in xs],
                "ys": [round(float(y), 4) for y in ys],
                "merge_height": round(merge_h, 4),
                "mid_x": round(float(mid_x), 2),
                "above_cut": above_cut,
            }
        )

    # Leaf positions are at 5, 15, 25, ..., 10*p - 5
    leaf_labels = []
    # Map leaf cluster IDs from truncated leaves via fcluster
    for i, lbl in enumerate(ivl):
        # Determine approximate cluster color by leaf count bucket
        x_pos = 5.0 + i * 10.0
        clean_lbl = str(lbl)
        leaf_labels.append({"x": x_pos, "label": clean_lbl})

    # Compute cluster color per x-region based on link merges crossing cut line
    # Sort links by x and color subtrees below cut height
    subtree_colors: dict[int, str] = {}
    color_idx = 0
    for link in sorted(links, key=lambda l: l["merge_height"]):
        if not link["above_cut"]:
            pass
    # Simple reliable coloring using parent-child containment on xs ranges
    # Assign color buckets by counting links strictly crossing cut_height
    crossing_x = []
    for link in links:
        if link["above_cut"]:
            if link["ys"][0] <= cut_height:
                crossing_x.append((link["xs"][0], link["id"]))
            if link["ys"][3] <= cut_height:
                crossing_x.append((link["xs"][3], link["id"]))
    crossing_x.sort(key=lambda t: t[0])

    def _x_color(x_val: float) -> str:
        if not crossing_x:
            return CLUSTER_COLORS[0]
        # Nearest branch root below cut line
        nearest = min(range(len(crossing_x)), key=lambda idx: abs(crossing_x[idx][0] - x_val))
        return CLUSTER_COLORS[nearest % len(CLUSTER_COLORS)]

    for link in links:
        link["color"] = "#64748b" if link["above_cut"] else _x_color(link["mid_x"])
    for leaf in leaf_labels:
        leaf["color"] = _x_color(leaf["x"])

    return {
        "max_x": float(leaves_count * 10.0),
        "max_y": round(max_dist * 1.08, 4),
        "cut_height": round(cut_height, 4),
        "n_leaves": leaves_count,
        "links": links,
        "leaves": leaf_labels,
    }


def run_hierarchical(
    artifacts: PreprocessArtifacts,
    k: int = 5,
    linkage_method: str = "ward",
    metric: str = "euclidean",
    k_min: int = 2,
    k_max: int = 10,
) -> tuple[dict[str, Any], np.ndarray, np.ndarray]:
    X = artifacts.X_model
    metric_note = None
    effective_metric = metric
    if linkage_method == "ward" and metric != "euclidean":
        effective_metric = "euclidean"
        metric_note = "Ward linkage requires Euclidean distance; metric automatically set to Euclidean."

    # SciPy linkage uses 'cityblock' instead of 'manhattan'
    scipy_metric = "cityblock" if effective_metric == "manhattan" else effective_metric
    dist_vec = pdist(X, metric=scipy_metric)
    dist_vec = np.nan_to_num(dist_vec, nan=0.0, posinf=0.0, neginf=0.0)
    Z = linkage(dist_vec, method=linkage_method)

    # Cophenetic correlation coefficient
    coph_corr, _ = cophenet(Z, dist_vec)
    coph_corr = 0.0 if np.isnan(coph_corr) else round(float(coph_corr), 4)

    max_allowed = max(2, min(k_max, len(X) - 1))
    min_allowed = max(2, min(k_min, max_allowed))
    chosen_k = max(2, min(int(k), len(X) - 1))

    # K-sweep using fast fcluster cuts from linkage matrix Z
    sweep = []
    best_sil_k = min_allowed
    best_sil = -2.0
    for cand in range(min_allowed, max_allowed + 1):
        lbl_tmp = fcluster(Z, t=cand, criterion="maxclust") - 1
        m = _safe_metrics(X, lbl_tmp)
        sweep.append(
            {
                "k": cand,
                "silhouette": m["silhouette"],
                "davies_bouldin": m["davies_bouldin"],
                "calinski_harabasz": m["calinski_harabasz"],
            }
        )
        if m["silhouette"] > best_sil:
            best_sil = m["silhouette"]
            best_sil_k = cand

    # Primary model fit with scikit-learn AgglomerativeClustering (consistent labels)
    model = AgglomerativeClustering(n_clusters=chosen_k, linkage=linkage_method, metric=effective_metric)
    labels = model.fit_predict(X)
    metrics = _safe_metrics(X, labels)
    metrics["cophenetic_correlation"] = coph_corr

    # Merge distance scree chart (last 20 merges)
    tail_n = min(20, len(Z))
    scree = [
        {"merge_step": i + 1, "n_clusters": int(tail_n - i + 1), "distance": round(float(Z[-tail_n + i, 2]), 4)}
        for i in range(tail_n)
    ]
    # Reorder from largest cluster merge (k=2) to finer merges for intuitive scree plot
    scree_desc = [
        {"n_clusters": i + 2, "distance": round(float(Z[-(i + 1), 2]), 4)}
        for i in range(min(15, len(Z)))
    ]

    dendro_svg = _build_interactive_dendrogram(Z, chosen_k, max_leaves=30)
    orig_centroids, scaled_centroids, radar_data = _centroid_matrices(artifacts, labels, None)
    points, centroids_plot, available_axes = _scatter_points(artifacts, labels, None)

    result = {
        "algorithm": "hierarchical",
        "k": chosen_k,
        "optimal_k_silhouette": best_sil_k,
        "params": {
            "linkage": linkage_method,
            "metric": effective_metric,
            "requested_metric": metric,
            "metric_note": metric_note,
            "k_min": min_allowed,
            "k_max": max_allowed,
        },
        "metrics": metrics,
        "sweep": sweep,
        "merge_scree": scree_desc,
        "dendrogram": dendro_svg,
        "distribution": _distribution_stats(artifacts, labels),
        "per_cluster_silhouette": _per_cluster_silhouette(X, labels),
        "centroids_original": orig_centroids,
        "centroids_scaled": scaled_centroids,
        "radar_data": radar_data,
        "scatter_points": points,
        "centroids_plot": centroids_plot,
        "available_axes": available_axes,
        "pca_explained": artifacts.pca_explained,
        "feature_names": artifacts.output_feature_names,
    }
    return result, labels, Z


def run_comparison(
    artifacts: PreprocessArtifacts,
    k: int = 5,
    kmeans_init: str = "k-means++",
    n_init: int = 15,
    max_iter: int = 300,
    random_state: int = 42,
    linkage_method: str = "ward",
    metric: str = "euclidean",
) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any], np.ndarray, np.ndarray, KMeans, np.ndarray]:
    km_res, km_model, km_labels = run_kmeans(
        artifacts,
        k=k,
        auto_k=False,
        init=kmeans_init,
        n_init=n_init,
        max_iter=max_iter,
        random_state=random_state,
    )
    hc_res, hc_labels, Z = run_hierarchical(
        artifacts,
        k=k,
        linkage_method=linkage_method,
        metric=metric,
    )

    # External agreement indices between the two clusterings
    ari = round(float(adjusted_rand_score(km_labels, hc_labels)), 4)
    nmi = round(float(normalized_mutual_info_score(km_labels, hc_labels)), 4)
    v_meas = round(float(v_measure_score(km_labels, hc_labels)), 4)
    fmi = round(float(fowlkes_mallows_score(km_labels, hc_labels)), 4)

    # Contingency / overlap matrix
    km_uniq = sorted(int(u) for u in np.unique(km_labels))
    hc_uniq = sorted(int(u) for u in np.unique(hc_labels))
    matrix = []
    for r in km_uniq:
        row = []
        for c in hc_uniq:
            row.append(int(np.sum((km_labels == r) & (hc_labels == c))))
        matrix.append(row)

    # Automated winner score (Silhouette higher, CH higher, DB lower)
    km_m = km_res["metrics"]
    hc_m = hc_res["metrics"]
    km_score = 0
    hc_score = 0
    reasons = []

    if km_m["silhouette"] > hc_m["silhouette"]:
        km_score += 2
        reasons.append(f"K-Means leads Silhouette ({km_m['silhouette']:.3f} vs {hc_m['silhouette']:.3f})")
    elif hc_m["silhouette"] > km_m["silhouette"]:
        hc_score += 2
        reasons.append(f"Hierarchical leads Silhouette ({hc_m['silhouette']:.3f} vs {km_m['silhouette']:.3f})")

    if km_m["davies_bouldin"] < hc_m["davies_bouldin"]:
        km_score += 1
        reasons.append(f"K-Means achieves lower Davies-Bouldin ({km_m['davies_bouldin']:.3f} vs {hc_m['davies_bouldin']:.3f})")
    elif hc_m["davies_bouldin"] < km_m["davies_bouldin"]:
        hc_score += 1
        reasons.append(f"Hierarchical achieves lower Davies-Bouldin ({hc_m['davies_bouldin']:.3f} vs {km_m['davies_bouldin']:.3f})")

    if km_m["calinski_harabasz"] > hc_m["calinski_harabasz"]:
        km_score += 1
        reasons.append(f"K-Means achieves higher Calinski-Harabasz ({km_m['calinski_harabasz']:.1f} vs {hc_m['calinski_harabasz']:.1f})")
    elif hc_m["calinski_harabasz"] > km_m["calinski_harabasz"]:
        hc_score += 1
        reasons.append(f"Hierarchical achieves higher Calinski-Harabasz ({hc_m['calinski_harabasz']:.1f} vs {km_m['calinski_harabasz']:.1f})")

    if km_score > hc_score:
        winner = "K-Means Clustering"
        winner_key = "kmeans"
    elif hc_score > km_score:
        winner = "Hierarchical Clustering"
        winner_key = "hierarchical"
    else:
        winner = "Tie (Both Comparable)"
        winner_key = "tie"

    comparison = {
        "k": k,
        "winner": winner,
        "winner_key": winner_key,
        "score_summary": {"kmeans": km_score, "hierarchical": hc_score},
        "reasons": reasons,
        "internal_metrics": [
            {
                "metric": "Silhouette Score",
                "direction": "Higher is better",
                "kmeans": km_m["silhouette"],
                "hierarchical": hc_m["silhouette"],
                "winner": "kmeans" if km_m["silhouette"] >= hc_m["silhouette"] else "hierarchical",
            },
            {
                "metric": "Davies-Bouldin Index",
                "direction": "Lower is better",
                "kmeans": km_m["davies_bouldin"],
                "hierarchical": hc_m["davies_bouldin"],
                "winner": "kmeans" if km_m["davies_bouldin"] <= hc_m["davies_bouldin"] else "hierarchical",
            },
            {
                "metric": "Calinski-Harabasz Index",
                "direction": "Higher is better",
                "kmeans": km_m["calinski_harabasz"],
                "hierarchical": hc_m["calinski_harabasz"],
                "winner": "kmeans" if km_m["calinski_harabasz"] >= hc_m["calinski_harabasz"] else "hierarchical",
            },
            {
                "metric": "Inertia (WCSS)",
                "direction": "K-Means only",
                "kmeans": km_m["inertia"],
                "hierarchical": None,
                "winner": "kmeans",
            },
            {
                "metric": "Cophenetic Correlation",
                "direction": "Hierarchical only",
                "kmeans": None,
                "hierarchical": hc_m["cophenetic_correlation"],
                "winner": "hierarchical",
            },
        ],
        "agreement_metrics": {
            "ari": ari,
            "nmi": nmi,
            "v_measure": v_meas,
            "fowlkes_mallows": fmi,
        },
        "contingency": {
            "row_labels": [f"KM {r}" for r in km_uniq],
            "col_labels": [f"HC {c}" for c in hc_uniq],
            "matrix": matrix,
        },
        "kmeans_scatter": km_res["scatter_points"],
        "hierarchical_scatter": hc_res["scatter_points"],
        "kmeans_centroids": km_res["centroids_plot"],
        "hierarchical_centroids": hc_res["centroids_plot"],
        "available_axes": km_res["available_axes"],
        "pca_explained": artifacts.pca_explained,
        "kmeans_params": km_res["params"],
        "hierarchical_params": hc_res["params"],
    }
    return comparison, km_res, hc_res, km_labels, hc_labels, km_model, Z
