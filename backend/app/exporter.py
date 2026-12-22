"""Export builders: Segmented CSV, JSON Report, Printable HTML/PDF Report, and PNG ZIP."""
from __future__ import annotations

import html
import io
import json
import zipfile
from datetime import datetime, timezone
from typing import Any, Optional

import numpy as np
import pandas as pd

from .charts import bytes_to_data_uri
from .insights import _estimate_annual_revenue_per_customer
from .preprocessing import PreprocessArtifacts


def build_segmented_csv_bytes(
    artifacts: PreprocessArtifacts,
    km_labels: Optional[np.ndarray],
    hc_labels: Optional[np.ndarray],
    insights: Optional[dict[str, Any]],
) -> bytes:
    df = artifacts.cleaned_df.copy()
    if km_labels is not None and len(km_labels) == len(df):
        df["KMeans_Cluster"] = km_labels
    if hc_labels is not None and len(hc_labels) == len(df):
        df["Hierarchical_Cluster"] = hc_labels
    if insights and km_labels is not None and len(km_labels) == len(df):
        p_map = {p["cluster"]: p for p in insights.get("personas", [])}
        df["Segment_Persona"] = [p_map.get(int(c), {}).get("name", f"Cluster {c}") for c in km_labels]
        df["Churn_Risk"] = [p_map.get(int(c), {}).get("churn_risk", "Unknown") for c in km_labels]
    df["Est_Annual_Revenue"] = _estimate_annual_revenue_per_customer(df).round(2)
    return df.to_csv(index=False).encode("utf-8")


def build_json_report_bytes(payload: dict[str, Any]) -> bytes:
    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "application": "Customer Segmentation Using K-Means and Hierarchical Clustering",
        **payload,
    }
    return json.dumps(report, indent=2, default=str).encode("utf-8")


def build_charts_zip_bytes(charts: dict[str, bytes]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        for filename, png_bytes in charts.items():
            zf.writestr(filename, png_bytes)
    buf.seek(0)
    return buf.read()


def build_html_report_bytes(
    dataset_name: str,
    prep_summary: dict[str, Any],
    km_res: dict[str, Any],
    hc_res: dict[str, Any],
    comparison: dict[str, Any],
    insights: dict[str, Any],
    charts: dict[str, bytes],
) -> bytes:
    exec_strip = insights.get("executive_strip", {})
    personas = insights.get("personas", [])
    internal = comparison.get("internal_metrics", [])
    agr = comparison.get("agreement_metrics", {})

    def esc(val: Any) -> str:
        return html.escape(str(val))

    metrics_rows = "".join(
        f"""
        <tr>
            <td><strong>{esc(r['metric'])}</strong></td>
            <td>{esc(r['direction'])}</td>
            <td>{esc(r['kmeans'] if r['kmeans'] is not None else '—')}</td>
            <td>{esc(r['hierarchical'] if r['hierarchical'] is not None else '—')}</td>
            <td><span class="pill {'pill-sky' if r['winner']=='kmeans' else 'pill-violet'}">{'K-Means' if r['winner']=='kmeans' else 'Hierarchical'}</span></td>
        </tr>
        """
        for r in internal
    )

    persona_cards = "".join(
        f"""
        <div class="persona-card" style="border-top: 3px solid {esc(p['color'])}">
            <div class="persona-header">
                <div>
                    <h3>{esc(p['name'])} <span class="muted">({esc(p['label'])})</span></h3>
                    <p class="tagline">{esc(p['tagline'])}</p>
                </div>
                <span class="pill">{esc(p['priority'])}</span>
            </div>
            <div class="mini-grid">
                <div><span class="lbl">Customers</span><strong>{p['count']} ({p['share_pct']}%)</strong></div>
                <div><span class="lbl">Est. Revenue</span><strong>${p['est_revenue']:,.0f} ({p['revenue_share_pct']}%)</strong></div>
                <div><span class="lbl">Avg Income</span><strong>${p['metrics']['avg_income']}k</strong></div>
                <div><span class="lbl">Avg Spend</span><strong>{p['metrics']['avg_spending']}/100</strong></div>
                <div><span class="lbl">Avg Freq</span><strong>{p['metrics']['avg_frequency']}/yr</strong></div>
                <div><span class="lbl">Churn Risk</span><strong>{esc(p['churn_risk'])}</strong></div>
            </div>
            <ul class="playbook">
                {''.join(f'<li>{esc(step)}</li>' for step in p.get('playbook', []))}
            </ul>
        </div>
        """
        for p in personas
    )

    chart_titles = {
        "01_kmeans_elbow_silhouette.png": "K-Means Elbow Curve & Silhouette Sweep",
        "02_kmeans_scatter_centroids.png": "K-Means Cluster Scatter & Centroids",
        "03_hierarchical_dendrogram.png": "Hierarchical Clustering Dendrogram",
        "04_correlation_heatmap.png": "Feature Correlation Heatmap",
        "05_algorithm_comparison_dashboard.png": "Algorithm Comparison Dashboard",
        "06_cluster_profiles_revenue.png": "Persona Revenue & Cohort Distribution",
    }

    chart_blocks = "".join(
        f"""
        <div class="chart-box">
            <h4>{esc(chart_titles.get(name, name))}</h4>
            <img src="{bytes_to_data_uri(png)}" alt="{esc(name)}" />
        </div>
        """
        for name, png in charts.items()
    )

    ts = datetime.now().strftime("%Y-%m-%d %H:%M")
    doc = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Executive Customer Segmentation Report — {esc(dataset_name)}</title>
<style>
  * {{ box-sizing: border-box; }}
  body {{
    font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif;
    background: #0b1120;
    color: #e2e8f0;
    margin: 0;
    padding: 32px;
    line-height: 1.5;
  }}
  .container {{ max-width: 1120px; margin: 0 auto; }}
  .hero {{
    background: linear-gradient(135deg, #111c34 0%, #0f172a 100%);
    border: 1px solid #1e293b;
    border-radius: 16px;
    padding: 28px 32px;
    margin-bottom: 24px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
  }}
  .hero h1 {{ margin: 0 0 6px; font-size: 26px; color: #f8fafc; }}
  .hero p {{ margin: 0; color: #94a3b8; font-size: 14px; }}
  .print-btn {{
    background: #38bdf8; color: #082f49; border: none; border-radius: 10px;
    padding: 10px 18px; font-weight: 700; cursor: pointer; font-size: 13px;
  }}
  .kpi-grid {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin-bottom: 24px; }}
  .kpi {{
    background: #111a2e; border: 1px solid #1e293b; border-radius: 12px; padding: 16px 18px;
  }}
  .kpi .lbl {{ color: #94a3b8; font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; }}
  .kpi .val {{ color: #f8fafc; font-size: 24px; font-weight: 700; margin-top: 4px; }}
  section {{
    background: #111a2e; border: 1px solid #1e293b; border-radius: 14px;
    padding: 22px 24px; margin-bottom: 22px;
  }}
  section h2 {{ margin: 0 0 14px; font-size: 18px; color: #f8fafc; border-bottom: 1px solid #1e293b; padding-bottom: 8px; }}
  table {{ width: 100%; border-collapse: collapse; font-size: 13px; }}
  th, td {{ padding: 10px 12px; text-align: left; border-bottom: 1px solid #1e293b; }}
  th {{ color: #94a3b8; font-weight: 600; font-size: 12px; text-transform: uppercase; }}
  .pill {{
    display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 600;
    background: #1e293b; color: #e2e8f0;
  }}
  .pill-sky {{ background: rgba(56,189,248,0.18); color: #38bdf8; }}
  .pill-violet {{ background: rgba(167,139,250,0.18); color: #a78bfa; }}
  .winner-banner {{
    background: rgba(52,211,153,0.12); border: 1px solid rgba(52,211,153,0.35);
    border-radius: 10px; padding: 12px 16px; margin-bottom: 14px; color: #a7f3d0; font-size: 14px;
  }}
  .persona-grid {{ display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; }}
  .persona-card {{
    background: #0f172a; border: 1px solid #1e293b; border-radius: 12px; padding: 16px; page-break-inside: avoid;
  }}
  .persona-header {{ display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-bottom: 12px; }}
  .persona-header h3 {{ margin: 0; font-size: 15px; color: #f8fafc; }}
  .tagline {{ margin: 3px 0 0; font-size: 12px; color: #94a3b8; }}
  .muted {{ color: #64748b; font-weight: 400; font-size: 12px; }}
  .mini-grid {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 10px; font-size: 12px; }}
  .mini-grid .lbl {{ display: block; color: #64748b; font-size: 11px; }}
  .playbook {{ margin: 8px 0 0; padding-left: 18px; color: #cbd5e1; font-size: 12px; }}
  .playbook li {{ margin-bottom: 4px; }}
  .charts-grid {{ display: grid; grid-template-columns: 1fr; gap: 18px; }}
  .chart-box {{ background: #0f172a; border: 1px solid #1e293b; border-radius: 12px; padding: 14px; page-break-inside: avoid; }}
  .chart-box h4 {{ margin: 0 0 10px; font-size: 13px; color: #cbd5e1; }}
  .chart-box img {{ width: 100%; height: auto; border-radius: 8px; display: block; }}
  footer {{ text-align: center; color: #64748b; font-size: 12px; margin-top: 24px; }}
  @media print {{
    body {{ background: #ffffff; color: #0f172a; padding: 12px; }}
    .print-btn {{ display: none; }}
    .hero, section, .kpi, .persona-card, .chart-box {{
      background: #ffffff; border-color: #cbd5e1; color: #0f172a;
    }}
    .hero h1, section h2, .kpi .val, .persona-header h3, .chart-box h4 {{ color: #0f172a; }}
    .hero p, .kpi .lbl, .tagline, th {{ color: #475569; }}
    .playbook {{ color: #1e293b; }}
    .winner-banner {{ background: #ecfdf5; color: #065f46; border-color: #6ee7b7; }}
  }}
</style>
</head>
<body>
<div class="container">
  <div class="hero">
    <div>
      <h1>Customer Segmentation Executive Report</h1>
      <p>Dataset: <strong>{esc(dataset_name)}</strong> &bull; Generated: {esc(ts)} &bull; K-Means vs Hierarchical Clustering</p>
    </div>
    <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
  </div>

  <div class="kpi-grid">
    <div class="kpi"><div class="lbl">Customers Analyzed</div><div class="val">{exec_strip.get('total_customers', 0):,}</div></div>
    <div class="kpi"><div class="lbl">Est. Annual Revenue</div><div class="val">${exec_strip.get('total_est_revenue', 0):,.0f}</div></div>
    <div class="kpi"><div class="lbl">Active Clusters (K)</div><div class="val">{km_res.get('k', '—')}</div></div>
    <div class="kpi"><div class="lbl">Recommended Model</div><div class="val" style="font-size:18px; color:#34d399;">{esc(comparison.get('winner', '—').split()[0])}</div></div>
  </div>

  <section>
    <h2>1. Algorithm Comparison &amp; Validation</h2>
    <div class="winner-banner">
      <strong>Winner: {esc(comparison.get('winner', '—'))}</strong> &mdash; {esc('; '.join(comparison.get('reasons', [])))}
    </div>
    <table>
      <thead><tr><th>Metric</th><th>Criterion</th><th>K-Means</th><th>Hierarchical</th><th>Lead</th></tr></thead>
      <tbody>{metrics_rows}</tbody>
    </table>
    <p style="margin-top:12px; font-size:13px; color:#94a3b8;">
      External Agreement &mdash; ARI: <strong>{agr.get('ari', 0):.4f}</strong> &bull;
      NMI: <strong>{agr.get('nmi', 0):.4f}</strong> &bull;
      V-Measure: <strong>{agr.get('v_measure', 0):.4f}</strong> &bull;
      Fowlkes-Mallows: <strong>{agr.get('fowlkes_mallows', 0):.4f}</strong>
    </p>
  </section>

  <section>
    <h2>2. Preprocessing Summary</h2>
    <p style="font-size:13px; color:#cbd5e1;">
      Raw rows: <strong>{prep_summary.get('raw_rows', 0)}</strong> &rarr; Clean rows: <strong>{prep_summary.get('clean_rows', 0)}</strong> &bull;
      Duplicates removed: <strong>{prep_summary.get('duplicates_removed', 0)}</strong> &bull;
      Outliers handled: <strong>{prep_summary.get('outliers_handled', 0)}</strong> &bull;
      Scaler: <strong>{esc(prep_summary.get('config', {}).get('scaler', 'standard'))}</strong> &bull;
      Encoding: <strong>{esc(prep_summary.get('config', {}).get('categorical_encoding', 'label'))}</strong> &bull;
      PCA Active: <strong>{'Yes' if prep_summary.get('config', {}).get('use_pca') else 'No'}</strong>
    </p>
  </section>

  <section>
    <h2>3. Business Personas &amp; Marketing Playbooks</h2>
    <div class="persona-grid">{persona_cards}</div>
  </section>

  <section>
    <h2>4. High-Resolution Analytical Figures</h2>
    <div class="charts-grid">{chart_blocks}</div>
  </section>

  <footer>Generated by Customer Segmentation Studio (FastAPI &bull; Scikit-learn &bull; SciPy &bull; Matplotlib &bull; Seaborn &bull; React)</footer>
</div>
</body>
</html>"""
    return doc.encode("utf-8")
