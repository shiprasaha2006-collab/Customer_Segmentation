"""Dynamic customer persona profiling, revenue analytics, playbooks, and single-customer predictor."""
from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from .clustering import CLUSTER_COLORS
from .preprocessing import PreprocessArtifacts, transform_single_customer


def _estimate_annual_revenue_per_customer(df: pd.DataFrame) -> pd.Series:
    if "Avg Order Value ($)" in df.columns and "Purchase Frequency" in df.columns:
        aov = pd.to_numeric(df["Avg Order Value ($)"], errors="coerce").fillna(80.0)
        freq = pd.to_numeric(df["Purchase Frequency"], errors="coerce").fillna(6.0)
        return aov * freq
    if "Annual Income (k$)" in df.columns and "Spending Score (1-100)" in df.columns:
        inc = pd.to_numeric(df["Annual Income (k$)"], errors="coerce").fillna(50.0)
        sp = pd.to_numeric(df["Spending Score (1-100)"], errors="coerce").fillna(50.0)
        return inc * sp * 0.6
    return pd.Series(np.full(len(df), 1200.0), index=df.index)


def _assign_persona_meta(
    inc_pct: float,
    sp_pct: float,
    rec_pct: float,
    freq_pct: float,
    used_names: set[str],
) -> dict[str, Any]:
    """Classify a cluster relative to overall dataset quantiles into a rich business persona."""
    if inc_pct >= 0.58 and sp_pct >= 0.58:
        base = {
            "name": "VIP Champions",
            "tagline": "High income, peak spending intensity & loyal cadence",
            "priority": "Tier 1 — Protect",
            "churn_risk": "Low",
            "badge_color": "#34d399",
            "playbook": [
                "Enroll in invite-only VIP concierge tier with early product drops.",
                "Offer complimentary express shipping and personalized styling/bundles.",
                "Run referral rewards targeting lookalike high-LTV households.",
                "Monitor satisfaction quarterly to safeguard top-line revenue share.",
            ],
        }
    elif inc_pct >= 0.58 and sp_pct < 0.45:
        base = {
            "name": "Affluent Savers",
            "tagline": "High purchasing power with cautious, selective spend",
            "priority": "Tier 1 — Activate",
            "churn_risk": "Medium",
            "badge_color": "#38bdf8",
            "playbook": [
                "Lead with quality, durability, and ROI messaging over deep discounts.",
                "Deploy curated high-ticket bundles and extended warranty incentives.",
                "Use personalized email storytelling featuring premium hero products.",
                "Trigger gentle cart-recovery reminders with concierge Q&A support.",
            ],
        }
    elif inc_pct < 0.45 and sp_pct >= 0.58:
        base = {
            "name": "Impulse Enthusiasts",
            "tagline": "Budget-conscious cohort with high engagement & spend score",
            "priority": "Tier 2 — Grow AOV",
            "churn_risk": "Low",
            "badge_color": "#f472b6",
            "playbook": [
                "Drive mobile-app flash drops, streak badges, and gamified points.",
                "Cross-sell affordable add-ons at checkout to lift average order value.",
                "Offer flexible BNPL / installment options on seasonal collections.",
                "Amplify creator/social proof campaigns inside preferred channels.",
            ],
        }
    elif rec_pct >= 0.65 or (inc_pct < 0.45 and sp_pct < 0.42):
        base = {
            "name": "At-Risk / Dormant",
            "tagline": "Low frequency and elevated recency — high win-back leverage",
            "priority": "Tier 3 — Win Back",
            "churn_risk": "High",
            "badge_color": "#f87171",
            "playbook": [
                "Launch 3-step automated win-back drip with escalating return voucher.",
                "Highlight essentials & value packs aligned with past purchases.",
                "Run a 1-click feedback pulse to diagnose friction or pricing gaps.",
                "Cap paid retargeting spend if unresponsive after 45 days.",
            ],
        }
    elif freq_pct >= 0.55 and sp_pct >= 0.48:
        base = {
            "name": "Rising Loyalists",
            "tagline": "Consistent buyers trending toward premium engagement",
            "priority": "Tier 2 — Upsell",
            "churn_risk": "Low",
            "badge_color": "#a78bfa",
            "playbook": [
                "Introduce tiered loyalty milestones unlocking VIP perks.",
                "Recommend next-tier category upgrades via dynamic product grids.",
                "Offer subscribe-and-save perks for repeat staple SKUs.",
                "Reward cross-channel adoption (web + app + in-store).",
            ],
        }
    else:
        base = {
            "name": "Steady Mainstream",
            "tagline": "Balanced middle-market anchor with predictable demand",
            "priority": "Tier 2 — Retain",
            "churn_risk": "Medium",
            "badge_color": "#fbbf24",
            "playbook": [
                "Maintain reliable seasonal promotions and family value bundles.",
                "Personalize newsletter cadence based on top category affinity.",
                "Incentivize free-shipping thresholds to expand basket size.",
                "Promote omnichannel pickup conveniences to strengthen habit.",
            ],
        }

    # Ensure unique persona names when K > 5
    name = base["name"]
    if name in used_names:
        suffix = 2
        while f"{name} #{suffix}" in used_names:
            suffix += 1
        base["name"] = f"{name} #{suffix}"
    used_names.add(base["name"])
    return base


def build_customer_insights(
    artifacts: PreprocessArtifacts,
    labels: np.ndarray,
    algorithm: str = "kmeans",
) -> dict[str, Any]:
    df = artifacts.cleaned_df.copy()
    df["_cluster"] = labels
    df["_est_revenue"] = _estimate_annual_revenue_per_customer(df)

    total_rev = float(df["_est_revenue"].sum())
    total_customers = int(len(df))
    unique = sorted(int(u) for u in np.unique(labels))

    def _global_range(col: str) -> tuple[float, float]:
        if col not in df.columns:
            return (0.0, 1.0)
        s = pd.to_numeric(df[col], errors="coerce").dropna()
        if s.empty:
            return (0.0, 1.0)
        return float(s.min()), float(s.max())

    def _pct_rank(val: float, bounds: tuple[float, float]) -> float:
        lo, hi = bounds
        return (val - lo) / max(hi - lo, 1e-9)

    inc_bounds = _global_range("Annual Income (k$)")
    sp_bounds = _global_range("Spending Score (1-100)")
    rec_bounds = _global_range("Recency (Days)")
    freq_bounds = _global_range("Purchase Frequency")
    aov_bounds = _global_range("Avg Order Value ($)")
    age_bounds = _global_range("Age")

    used_names: set[str] = set()
    personas = []
    revenue_chart = []

    for c in unique:
        sub = df[df["_cluster"] == c]
        count = int(len(sub))
        seg_rev = float(sub["_est_revenue"].sum())
        avg_inc = float(pd.to_numeric(sub["Annual Income (k$)"], errors="coerce").mean()) if "Annual Income (k$)" in sub.columns else 0.0
        avg_sp = float(pd.to_numeric(sub["Spending Score (1-100)"], errors="coerce").mean()) if "Spending Score (1-100)" in sub.columns else 0.0
        avg_freq = float(pd.to_numeric(sub["Purchase Frequency"], errors="coerce").mean()) if "Purchase Frequency" in sub.columns else 0.0
        avg_aov = float(pd.to_numeric(sub["Avg Order Value ($)"], errors="coerce").mean()) if "Avg Order Value ($)" in sub.columns else 0.0
        avg_rec = float(pd.to_numeric(sub["Recency (Days)"], errors="coerce").mean()) if "Recency (Days)" in sub.columns else 30.0
        avg_age = float(pd.to_numeric(sub["Age"], errors="coerce").mean()) if "Age" in sub.columns else 0.0
        avg_tenure = float(pd.to_numeric(sub["Tenure (Months)"], errors="coerce").mean()) if "Tenure (Months)" in sub.columns else 0.0

        meta = _assign_persona_meta(
            inc_pct=_pct_rank(avg_inc, inc_bounds),
            sp_pct=_pct_rank(avg_sp, sp_bounds),
            rec_pct=_pct_rank(avg_rec, rec_bounds),
            freq_pct=_pct_rank(avg_freq, freq_bounds),
            used_names=used_names,
        )

        # Category & channel affinities
        cat_affinity = []
        if "Preferred Category" in sub.columns:
            vc = sub["Preferred Category"].value_counts(normalize=True).head(3)
            cat_affinity = [{"name": str(k), "pct": round(float(v * 100), 1)} for k, v in vc.items()]
        ch_affinity = []
        if "Preferred Channel" in sub.columns:
            vc = sub["Preferred Channel"].value_counts(normalize=True).head(3)
            ch_affinity = [{"name": str(k), "pct": round(float(v * 100), 1)} for k, v in vc.items()]

        color = CLUSTER_COLORS[c % len(CLUSTER_COLORS)]
        persona = {
            "cluster": c,
            "label": f"Cluster {c}",
            "name": meta["name"],
            "tagline": meta["tagline"],
            "priority": meta["priority"],
            "churn_risk": meta["churn_risk"],
            "badge_color": meta["badge_color"],
            "color": color,
            "count": count,
            "share_pct": round(count / max(total_customers, 1) * 100, 1),
            "est_revenue": round(seg_rev, 0),
            "revenue_share_pct": round(seg_rev / max(total_rev, 1.0) * 100, 1),
            "avg_clv": round(seg_rev / max(count, 1), 0),
            "metrics": {
                "avg_income": round(avg_inc, 1),
                "avg_spending": round(avg_sp, 1),
                "avg_frequency": round(avg_freq, 1),
                "avg_aov": round(avg_aov, 2),
                "avg_recency": round(avg_rec, 1),
                "avg_age": round(avg_age, 1),
                "avg_tenure": round(avg_tenure, 1),
            },
            "category_affinity": cat_affinity,
            "channel_affinity": ch_affinity,
            "playbook": meta["playbook"],
            "_radar_scores": {
                "Income": round(_pct_rank(avg_inc, inc_bounds) * 100, 1),
                "Spending": round(_pct_rank(avg_sp, sp_bounds) * 100, 1),
                "Frequency": round(_pct_rank(avg_freq, freq_bounds) * 100, 1),
                "Order Value": round(_pct_rank(avg_aov, aov_bounds) * 100, 1),
                "Freshness": round((1.0 - _pct_rank(avg_rec, rec_bounds)) * 100, 1),
                "Age": round(_pct_rank(avg_age, age_bounds) * 100, 1),
            },
        }
        personas.append(persona)
        revenue_chart.append(
            {
                "cluster": f"C{c}: {meta['name']}",
                "short_name": meta["name"],
                "revenue": round(seg_rev, 0),
                "share_pct": persona["revenue_share_pct"],
                "customers": count,
                "avg_clv": persona["avg_clv"],
                "color": color,
            }
        )

    # Sort revenue chart descending for executive clarity
    revenue_chart_sorted = sorted(revenue_chart, key=lambda r: r["revenue"], reverse=True)

    # Build radar data indexed by behavioral axis
    axes = ["Income", "Spending", "Frequency", "Order Value", "Freshness", "Age"]
    radar_data = []
    for ax in axes:
        entry: dict[str, Any] = {"metric": ax}
        for p in personas:
            entry[p["name"]] = p["_radar_scores"][ax]
        radar_data.append(entry)

    # Strip internal _radar_scores before JSON response
    for p in personas:
        p.pop("_radar_scores", None)

    top_persona = max(personas, key=lambda p: p["revenue_share_pct"]) if personas else None
    high_risk_rev = sum(p["est_revenue"] for p in personas if p["churn_risk"] == "High")

    # Build input schema for the live Segment Predictor
    predictor_schema = []
    for col in artifacts.numeric_features:
        s = pd.to_numeric(df[col], errors="coerce").dropna()
        predictor_schema.append(
            {
                "name": col,
                "kind": "numeric",
                "min": round(float(s.min()), 1) if not s.empty else 0.0,
                "max": round(float(s.max()), 1) if not s.empty else 100.0,
                "default": round(float(s.median()), 1) if not s.empty else 50.0,
                "step": 0.5 if float(s.max() - s.min()) <= 50 else 1.0,
            }
        )
    for col in artifacts.categorical_features:
        options = sorted(df[col].dropna().astype(str).unique().tolist())
        predictor_schema.append(
            {
                "name": col,
                "kind": "categorical",
                "options": options,
                "default": options[0] if options else "",
            }
        )

    return {
        "algorithm": algorithm,
        "executive_strip": {
            "total_customers": total_customers,
            "total_est_revenue": round(total_rev, 0),
            "avg_annual_value": round(total_rev / max(total_customers, 1), 0),
            "top_segment_name": top_persona["name"] if top_persona else "N/A",
            "top_segment_share": top_persona["revenue_share_pct"] if top_persona else 0.0,
            "high_risk_revenue": round(high_risk_rev, 0),
            "high_risk_share": round(high_risk_rev / max(total_rev, 1.0) * 100, 1),
        },
        "personas": personas,
        "revenue_chart": revenue_chart_sorted,
        "radar_data": radar_data,
        "predictor_schema": predictor_schema,
    }


def predict_customer_segment(
    artifacts: PreprocessArtifacts,
    raw_features: dict[str, Any],
    labels: np.ndarray,
    insights: dict[str, Any],
    algorithm: str = "kmeans",
    kmeans_model: Any = None,
) -> dict[str, Any]:
    vec = transform_single_customer(artifacts, raw_features)
    unique = sorted(int(u) for u in np.unique(labels))

    if algorithm == "kmeans" and kmeans_model is not None:
        centers = kmeans_model.cluster_centers_
        dists = np.linalg.norm(centers - vec, axis=1)
        pred_cluster = int(kmeans_model.predict(vec)[0])
    else:
        centers = np.array([artifacts.X_model[labels == c].mean(axis=0) for c in unique])
        dists = np.linalg.norm(centers - vec, axis=1)
        pred_cluster = int(unique[int(np.argmin(dists))])

    # Convert distances into intuitive softmax confidence probabilities
    neg_d = -dists
    exp_d = np.exp(neg_d - np.max(neg_d))
    probs = exp_d / np.sum(exp_d)

    persona_map = {p["cluster"]: p for p in insights.get("personas", [])}
    matched = persona_map.get(pred_cluster, {})

    ranking = sorted(
        [
            {
                "cluster": int(c),
                "name": persona_map.get(int(c), {}).get("name", f"Cluster {c}"),
                "color": CLUSTER_COLORS[int(c) % len(CLUSTER_COLORS)],
                "distance": round(float(dists[idx]), 4),
                "probability_pct": round(float(probs[idx] * 100), 1),
            }
            for idx, c in enumerate(unique)
        ],
        key=lambda r: r["distance"],
    )

    return {
        "algorithm": algorithm,
        "predicted_cluster": pred_cluster,
        "persona": matched,
        "confidence_pct": round(float(probs[unique.index(pred_cluster)] * 100), 1),
        "rankings": ranking,
        "input_features": raw_features,
    }
