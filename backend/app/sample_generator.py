"""Synthetic retail customer cohort generator with realistic personas."""
from __future__ import annotations

import numpy as np
import pandas as pd

CATEGORIES = ["Electronics", "Fashion", "Home & Living", "Beauty", "Groceries", "Sports"]
CHANNELS = ["Web", "Mobile App", "In-Store", "Omnichannel"]
GENDERS = ["Female", "Male"]

# (age_mu, age_sd, income_mu, income_sd, spend_mu, spend_sd, freq_mu, freq_sd, aov_mu, aov_sd, recency_mu, recency_sd, tenure_mu, cat_weights, ch_weights)
ARCHETYPES = [
    (34, 6, 92, 14, 82, 9, 22, 4, 210, 40, 8, 5, 36, [0.30, 0.25, 0.15, 0.15, 0.05, 0.10], [0.25, 0.40, 0.10, 0.25]),  # VIP Champions
    (43, 10, 90, 15, 22, 9, 5, 2, 145, 35, 62, 22, 28, [0.25, 0.15, 0.30, 0.05, 0.15, 0.10], [0.35, 0.15, 0.35, 0.15]),  # Affluent Savers
    (25, 5, 28, 9, 78, 10, 18, 4, 72, 18, 14, 7, 14, [0.15, 0.40, 0.05, 0.25, 0.05, 0.10], [0.15, 0.55, 0.15, 0.15]),   # Impulse Shoppers
    (40, 11, 56, 10, 50, 9, 11, 3, 105, 22, 28, 12, 24, [0.15, 0.20, 0.20, 0.15, 0.20, 0.10], [0.25, 0.25, 0.25, 0.25]), # Steady Mainstream
    (48, 12, 27, 9, 20, 9, 4, 2, 52, 16, 95, 30, 19, [0.05, 0.10, 0.15, 0.05, 0.55, 0.10], [0.15, 0.10, 0.65, 0.10]),    # Dormant Budget
    (30, 7, 68, 11, 66, 8, 15, 3, 155, 28, 18, 8, 22, [0.20, 0.20, 0.10, 0.10, 0.05, 0.35], [0.20, 0.35, 0.15, 0.30]),   # Active Growth
]


def generate_retail_cohort(
    n_samples: int = 300,
    n_segments: int = 5,
    seed: int = 42,
    missing_rate: float = 0.0,
    outlier_rate: float = 0.0,
    include_duplicates: bool = False,
) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    n_segments = max(3, min(6, n_segments))
    archetypes = ARCHETYPES[:n_segments]

    weights = np.array([1.0] * n_segments)
    weights = weights / weights.sum()
    counts = rng.multinomial(n_samples, weights)

    rows = []
    for seg_idx, count in enumerate(counts):
        (
            age_mu, age_sd, inc_mu, inc_sd, sp_mu, sp_sd,
            fr_mu, fr_sd, aov_mu, aov_sd, rec_mu, rec_sd,
            ten_mu, cat_w, ch_w,
        ) = archetypes[seg_idx]
        for _ in range(int(count)):
            age = int(np.clip(rng.normal(age_mu, age_sd), 18, 72))
            income = round(float(np.clip(rng.normal(inc_mu, inc_sd), 14, 150)), 1)
            spend = int(np.clip(rng.normal(sp_mu, sp_sd), 1, 99))
            freq = int(np.clip(rng.normal(fr_mu, fr_sd), 1, 36))
            aov = round(float(np.clip(rng.normal(aov_mu, aov_sd), 18, 420)), 2)
            recency = int(np.clip(rng.normal(rec_mu, rec_sd), 1, 180))
            tenure = int(np.clip(rng.normal(ten_mu, 11), 1, 84))
            gender = str(rng.choice(GENDERS, p=[0.54, 0.46]))
            cat = str(rng.choice(CATEGORIES, p=cat_w))
            ch = str(rng.choice(CHANNELS, p=ch_w))
            rows.append(
                {
                    "Gender": gender,
                    "Age": age,
                    "Annual Income (k$)": income,
                    "Spending Score (1-100)": spend,
                    "Purchase Frequency": freq,
                    "Avg Order Value ($)": aov,
                    "Recency (Days)": recency,
                    "Tenure (Months)": tenure,
                    "Preferred Category": cat,
                    "Preferred Channel": ch,
                }
            )

    df = pd.DataFrame(rows).sample(frac=1.0, random_state=seed).reset_index(drop=True)
    df.insert(0, "CustomerID", [f"CUST-{i + 1:04d}" for i in range(len(df))])

    # Inject optional outliers for preprocessing demo
    if outlier_rate > 0:
        n_out = max(1, int(len(df) * outlier_rate))
        out_idx = rng.choice(df.index, size=n_out, replace=False)
        for idx in out_idx:
            df.loc[idx, "Annual Income (k$)"] = round(float(rng.uniform(210, 340)), 1)
            df.loc[idx, "Avg Order Value ($)"] = round(float(rng.uniform(620, 980)), 2)
            df.loc[idx, "Purchase Frequency"] = int(rng.integers(55, 85))

    # Inject optional missing values for preprocessing demo
    if missing_rate > 0:
        target_cols = [
            "Age",
            "Annual Income (k$)",
            "Spending Score (1-100)",
            "Purchase Frequency",
            "Avg Order Value ($)",
            "Gender",
        ]
        for col in target_cols:
            n_miss = max(1, int(len(df) * missing_rate * 0.7))
            miss_idx = rng.choice(df.index, size=min(n_miss, len(df) // 4), replace=False)
            df.loc[miss_idx, col] = np.nan

    # Inject optional duplicate rows
    if include_duplicates and len(df) >= 10:
        dup_rows = df.sample(n=min(8, max(3, len(df) // 40)), random_state=seed)
        df = pd.concat([df, dup_rows], ignore_index=True)

    return df
