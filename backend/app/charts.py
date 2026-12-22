"""High-resolution dark-theme Matplotlib & Seaborn figure generators."""
from __future__ import annotations

import base64
import io
from typing import Any, Optional

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns
from scipy.cluster.hierarchy import dendrogram

from .clustering import CLUSTER_COLORS
from .preprocessing import PreprocessArtifacts

BG = "#0b1120"
PANEL = "#111a2e"
GRID = "#1e293b"
TEXT = "#e2e8f0"
MUTED = "#94a3b8"


def _apply_dark_theme(fig: plt.Figure, axes_list: list[plt.Axes]) -> None:
    fig.patch.set_facecolor(BG)
    for ax in axes_list:
        ax.set_facecolor(PANEL)
        ax.tick_params(colors=MUTED, labelsize=9)
        ax.xaxis.label.set_color(TEXT)
        ax.yaxis.label.set_color(TEXT)
        ax.title.set_color("#f8fafc")
        for spine in ax.spines.values():
            spine.set_color(GRID)
        ax.grid(True, color=GRID, linestyle="--", alpha=0.55)


def _fig_to_bytes(fig: plt.Figure) -> bytes:
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=150, bbox_inches="tight", facecolor=fig.get_facecolor())
    plt.close(fig)
    buf.seek(0)
    return buf.read()


def bytes_to_data_uri(data: bytes) -> str:
    return "data:image/png;base64," + base64.b64encode(data).decode("ascii")


def render_kmeans_elbow_silhouette(km_res: dict[str, Any]) -> bytes:
    sweep = km_res.get("sweep", [])
    ks = [s["k"] for s in sweep]
    inertias = [s["inertia"] for s in sweep]
    sils = [s["silhouette"] for s in sweep]
    chosen_k = km_res.get("k")

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11, 4.4))
    _apply_dark_theme(fig, [ax1, ax2])

    ax1.plot(ks, inertias, marker="o", linewidth=2.4, color="#38bdf8", markersize=7)
    if chosen_k in ks:
        idx = ks.index(chosen_k)
        ax1.scatter([chosen_k], [inertias[idx]], color="#fbbf24", s=130, zorder=5, label=f"Selected K={chosen_k}")
        ax1.legend(facecolor=PANEL, edgecolor=GRID, labelcolor=TEXT, fontsize=8.5)
    ax1.set_title("K-Means Elbow Curve (WCSS / Inertia)", fontsize=11, fontweight="bold", pad=10)
    ax1.set_xlabel("Number of Clusters (K)")
    ax1.set_ylabel("Inertia (Within-Cluster SSE)")

    ax2.plot(ks, sils, marker="s", linewidth=2.4, color="#a78bfa", markersize=7)
    if chosen_k in ks:
        idx = ks.index(chosen_k)
        ax2.scatter([chosen_k], [sils[idx]], color="#34d399", s=130, zorder=5, label=f"K={chosen_k} ({sils[idx]:.3f})")
        ax2.legend(facecolor=PANEL, edgecolor=GRID, labelcolor=TEXT, fontsize=8.5)
    ax2.set_title("Silhouette Score Sweep", fontsize=11, fontweight="bold", pad=10)
    ax2.set_xlabel("Number of Clusters (K)")
    ax2.set_ylabel("Mean Silhouette Coefficient")

    fig.tight_layout(pad=2.0)
    return _fig_to_bytes(fig)


def render_kmeans_scatter_centroids(artifacts: PreprocessArtifacts, labels: np.ndarray, km_res: dict[str, Any]) -> bytes:
    fig, ax = plt.subplots(figsize=(8.6, 5.4))
    _apply_dark_theme(fig, [ax])

    df = artifacts.cleaned_df
    if "Annual Income (k$)" in df.columns and "Spending Score (1-100)" in df.columns:
        x = pd.to_numeric(df["Annual Income (k$)"], errors="coerce").to_numpy()
        y = pd.to_numeric(df["Spending Score (1-100)"], errors="coerce").to_numpy()
        xlabel, ylabel = "Annual Income (k$)", "Spending Score (1-100)"
    else:
        x = artifacts.pca_coords[:, 0]
        y = artifacts.pca_coords[:, 1]
        xlabel = f"PC1 ({artifacts.pca_explained[0]:.1f}%)"
        ylabel = f"PC2 ({artifacts.pca_explained[1]:.1f}%)"

    unique = sorted(int(u) for u in np.unique(labels))
    for c in unique:
        mask = labels == c
        color = CLUSTER_COLORS[c % len(CLUSTER_COLORS)]
        ax.scatter(x[mask], y[mask], c=color, label=f"Cluster {c} (n={mask.sum()})", s=46, alpha=0.85, edgecolors="#0f172a", linewidths=0.5)
        ax.scatter([np.nanmean(x[mask])], [np.nanmean(y[mask])], c=color, marker="X", s=240, edgecolors="#ffffff", linewidths=1.5, zorder=6)

    ax.set_title(f"K-Means Clusters & Centroids (K={km_res['k']}, Silhouette={km_res['metrics']['silhouette']:.3f})", fontsize=11.5, fontweight="bold", pad=10)
    ax.set_xlabel(xlabel)
    ax.set_ylabel(ylabel)
    ax.legend(facecolor=PANEL, edgecolor=GRID, labelcolor=TEXT, fontsize=8.5, loc="best")
    fig.tight_layout(pad=1.5)
    return _fig_to_bytes(fig)


def render_hierarchical_dendrogram(Z: np.ndarray, hc_res: dict[str, Any]) -> bytes:
    fig, ax = plt.subplots(figsize=(10.5, 5.2))
    _apply_dark_theme(fig, [ax])

    cut_h = hc_res["dendrogram"]["cut_height"]
    with plt.rc_context({"lines.linewidth": 1.3}):
        dendrogram(
            Z,
            truncate_mode="lastp",
            p=30,
            leaf_rotation=90.0,
            leaf_font_size=8.0,
            show_contracted=True,
            color_threshold=cut_h,
            ax=ax,
            above_threshold_color="#64748b",
        )
    ax.axhline(y=cut_h, color="#f472b6", linestyle="--", linewidth=1.8, label=f"Cut Height = {cut_h:.2f} (K={hc_res['k']})")
    ax.set_title(
        f"Hierarchical Clustering Dendrogram ({hc_res['params']['linkage'].title()} / {hc_res['params']['metric'].title()}) — Cophenetic r={hc_res['metrics']['cophenetic_correlation']:.3f}",
        fontsize=11,
        fontweight="bold",
        pad=10,
    )
    ax.set_xlabel("Customer Clusters (Truncated to 30 Leaves)")
    ax.set_ylabel("Merge Distance")
    ax.legend(facecolor=PANEL, edgecolor=GRID, labelcolor=TEXT, fontsize=9)
    fig.tight_layout(pad=1.5)
    return _fig_to_bytes(fig)


def render_correlation_heatmap(artifacts: PreprocessArtifacts) -> bytes:
    corr_cols = artifacts.encoded_feature_names[:10]
    corr = artifacts.encoded_df[corr_cols].corr().fillna(0.0)
    short_labels = [c.replace(" (1-100)", "").replace(" (k$)", "").replace(" ($)", "")[:18] for c in corr_cols]
    corr.index = short_labels
    corr.columns = short_labels

    fig, ax = plt.subplots(figsize=(8.6, 6.2))
    _apply_dark_theme(fig, [ax])
    cmap = sns.diverging_palette(250, 15, s=80, l=55, as_cmap=True)
    hm = sns.heatmap(
        corr,
        annot=True,
        fmt=".2f",
        cmap=cmap,
        vmin=-1,
        vmax=1,
        linewidths=0.6,
        linecolor=BG,
        cbar_kws={"shrink": 0.85},
        annot_kws={"size": 8.5},
        ax=ax,
    )
    ax.set_title("Feature Correlation Matrix Heatmap", fontsize=11.5, fontweight="bold", pad=12)
    ax.grid(False)
    plt.setp(ax.get_xticklabels(), rotation=35, ha="right", color=TEXT, fontsize=8.5)
    plt.setp(ax.get_yticklabels(), rotation=0, color=TEXT, fontsize=8.5)
    cbar = hm.collections[0].colorbar
    cbar.ax.tick_params(colors=MUTED, labelsize=8.5)
    fig.tight_layout(pad=1.5)
    return _fig_to_bytes(fig)


def render_comparison_dashboard(
    artifacts: PreprocessArtifacts,
    km_labels: np.ndarray,
    hc_labels: np.ndarray,
    comparison: dict[str, Any],
) -> bytes:
    fig, axes = plt.subplots(1, 3, figsize=(13.5, 4.5))
    _apply_dark_theme(fig, list(axes))

    x = artifacts.pca_coords[:, 0]
    y = artifacts.pca_coords[:, 1]
    xl = f"PC1 ({artifacts.pca_explained[0]:.1f}%)"
    yl = f"PC2 ({artifacts.pca_explained[1]:.1f}%)"

    for ax, lbls, title in [
        (axes[0], km_labels, f"K-Means (K={comparison['k']})"),
        (axes[1], hc_labels, f"Hierarchical ({comparison['hierarchical_params']['linkage'].title()})"),
    ]:
        for c in sorted(int(u) for u in np.unique(lbls)):
            m = lbls == c
            ax.scatter(x[m], y[m], c=CLUSTER_COLORS[c % len(CLUSTER_COLORS)], s=32, alpha=0.85, label=f"C{c}")
        ax.set_title(title, fontsize=10.5, fontweight="bold")
        ax.set_xlabel(xl)
        ax.set_ylabel(yl)
        ax.legend(facecolor=PANEL, edgecolor=GRID, labelcolor=TEXT, fontsize=7.5, ncol=2)

    # Metrics agreement bar
    agr = comparison["agreement_metrics"]
    names = ["ARI", "NMI", "V-Measure", "Fowlkes-\nMallows"]
    vals = [agr["ari"], agr["nmi"], agr["v_measure"], agr["fowlkes_mallows"]]
    bars = axes[2].bar(names, vals, color=["#38bdf8", "#a78bfa", "#34d399", "#fbbf24"], width=0.58)
    axes[2].set_ylim(0, 1.15)
    axes[2].set_title(f"Agreement & Winner: {comparison['winner'].split()[0]}", fontsize=10.5, fontweight="bold")
    axes[2].set_ylabel("Index Score (0–1)")
    for b, v in zip(bars, vals):
        axes[2].text(b.get_x() + b.get_width() / 2, v + 0.03, f"{v:.3f}", ha="center", color=TEXT, fontsize=8.5, fontweight="bold")

    fig.tight_layout(pad=1.8)
    return _fig_to_bytes(fig)


def render_cluster_profiles_revenue(insights: dict[str, Any]) -> bytes:
    rev_rows = insights.get("revenue_chart", [])
    names = [r["short_name"] for r in rev_rows]
    revs = [r["revenue"] / 1000.0 for r in rev_rows]
    counts = [r["customers"] for r in rev_rows]
    colors = [r["color"] for r in rev_rows]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11.2, 4.6))
    _apply_dark_theme(fig, [ax1, ax2])

    y_pos = np.arange(len(names))
    ax1.barh(y_pos, revs, color=colors, height=0.6)
    ax1.set_yticks(y_pos)
    ax1.set_yticklabels(names, color=TEXT, fontsize=9)
    ax1.invert_yaxis()
    ax1.set_xlabel("Estimated Annual Revenue ($k)")
    ax1.set_title("Revenue Contribution by Persona", fontsize=11, fontweight="bold")
    for idx, val in enumerate(revs):
        ax1.text(val + max(revs, default=1) * 0.02, idx, f"${val:,.1f}k", va="center", color=TEXT, fontsize=8.5)

    wedges, texts, autotexts = ax2.pie(
        counts,
        labels=None,
        colors=colors,
        autopct="%1.1f%%",
        startangle=90,
        pctdistance=0.75,
        wedgeprops={"width": 0.44, "edgecolor": BG, "linewidth": 1.5},
    )
    for t in autotexts:
        t.set_color("#f8fafc")
        t.set_fontsize(8.5)
        t.set_fontweight("bold")
    ax2.set_title("Customer Cohort Distribution", fontsize=11, fontweight="bold", color="#f8fafc")
    ax2.legend(wedges, [f"{n} ({c})" for n, c in zip(names, counts)], loc="center left", bbox_to_anchor=(0.95, 0.5), facecolor=PANEL, edgecolor=GRID, labelcolor=TEXT, fontsize=8)

    fig.tight_layout(pad=1.8)
    return _fig_to_bytes(fig)


def generate_all_charts(
    artifacts: PreprocessArtifacts,
    km_res: dict[str, Any],
    hc_res: dict[str, Any],
    km_labels: np.ndarray,
    hc_labels: np.ndarray,
    Z: np.ndarray,
    comparison: dict[str, Any],
    insights: dict[str, Any],
) -> dict[str, bytes]:
    return {
        "01_kmeans_elbow_silhouette.png": render_kmeans_elbow_silhouette(km_res),
        "02_kmeans_scatter_centroids.png": render_kmeans_scatter_centroids(artifacts, km_labels, km_res),
        "03_hierarchical_dendrogram.png": render_hierarchical_dendrogram(Z, hc_res),
        "04_correlation_heatmap.png": render_correlation_heatmap(artifacts),
        "05_algorithm_comparison_dashboard.png": render_comparison_dashboard(artifacts, km_labels, hc_labels, comparison),
        "06_cluster_profiles_revenue.png": render_cluster_profiles_revenue(insights),
    }
