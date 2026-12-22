"""Data diagnostics, preprocessing pipeline, encoding, scaling, and PCA."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Optional

import numpy as np
import pandas as pd
from sklearn.decomposition import PCA
from sklearn.preprocessing import LabelEncoder, MinMaxScaler, RobustScaler, StandardScaler

ID_HINTS = {"id", "customerid", "customer_id", "cust_id", "index", "uuid", "email", "name", "phone"}
DEFAULT_FEATURE_PRIORITY = [
    "Annual Income (k$)",
    "Spending Score (1-100)",
    "Purchase Frequency",
    "Avg Order Value ($)",
    "Age",
    "Recency (Days)",
    "Tenure (Months)",
]


def safe_float(val: Any, ndigits: int = 4) -> Optional[float]:
    if val is None:
        return None
    try:
        f = float(val)
        if np.isnan(f) or np.isinf(f):
            return None
        return round(f, ndigits)
    except Exception:
        return None


def is_id_column(col_name: str, series: pd.Series) -> bool:
    norm = col_name.strip().lower().replace(" ", "_")
    if norm in ID_HINTS or norm.endswith("_id") or norm.startswith("id_"):
        return True
    if not pd.api.types.is_numeric_dtype(series) and len(series) > 10:
        nunique = series.nunique(dropna=True)
        if nunique == len(series.dropna()):
            return True
    return False


def get_default_features(df: pd.DataFrame) -> list[str]:
    selected = [c for c in DEFAULT_FEATURE_PRIORITY if c in df.columns and pd.api.types.is_numeric_dtype(df[c])]
    if len(selected) >= 2:
        return selected
    numeric_cols = [c for c in df.columns if pd.api.types.is_numeric_dtype(df[c]) and not is_id_column(c, df[c])]
    return numeric_cols[:8] if numeric_cols else list(df.columns[:4])


def compute_dataset_diagnostics(df: pd.DataFrame) -> dict[str, Any]:
    columns_info = []
    numeric_cols = []
    categorical_cols = []
    for col in df.columns:
        s = df[col]
        is_num = bool(pd.api.types.is_numeric_dtype(s))
        is_id = bool(is_id_column(col, s))
        missing = int(s.isna().sum())
        nunique = int(s.nunique(dropna=True))
        if is_num and not is_id:
            numeric_cols.append(col)
        elif not is_num and not is_id:
            categorical_cols.append(col)

        info: dict[str, Any] = {
            "name": col,
            "dtype": str(s.dtype),
            "kind": "id" if is_id else ("numeric" if is_num else "categorical"),
            "missing_count": missing,
            "missing_pct": round(missing / max(len(df), 1) * 100, 2),
            "unique_count": nunique,
            "sample_values": [
                None if pd.isna(v) else (round(float(v), 2) if is_num else str(v))
                for v in s.dropna().head(3).tolist()
            ],
        }
        if is_num and s.dropna().shape[0] > 0:
            clean = pd.to_numeric(s, errors="coerce").dropna()
            q1, q3 = float(clean.quantile(0.25)), float(clean.quantile(0.75))
            iqr = q3 - q1
            outliers = int(((clean < q1 - 1.5 * iqr) | (clean > q3 + 1.5 * iqr)).sum()) if iqr > 0 else 0
            info.update(
                {
                    "min": safe_float(clean.min(), 2),
                    "max": safe_float(clean.max(), 2),
                    "mean": safe_float(clean.mean(), 2),
                    "median": safe_float(clean.median(), 2),
                    "std": safe_float(clean.std(), 2),
                    "outlier_count": outliers,
                }
            )
        columns_info.append(info)

    total_cells = max(int(df.shape[0] * df.shape[1]), 1)
    total_missing = int(df.isna().sum().sum())
    dup_count = int(df.duplicated().sum())
    quality_score = max(
        0.0,
        round(100.0 - (total_missing / total_cells) * 100.0 * 2.5 - (dup_count / max(len(df), 1)) * 100.0 * 1.5, 1),
    )

    return {
        "row_count": int(len(df)),
        "col_count": int(len(df.columns)),
        "missing_total": total_missing,
        "missing_pct": round(total_missing / total_cells * 100, 2),
        "duplicate_count": dup_count,
        "quality_score": quality_score,
        "numeric_columns": numeric_cols,
        "categorical_columns": categorical_cols,
        "default_features": get_default_features(df),
        "columns": columns_info,
    }


@dataclass
class PreprocessArtifacts:
    config: dict[str, Any]
    selected_features: list[str]
    numeric_features: list[str]
    categorical_features: list[str]
    encoded_feature_names: list[str]
    output_feature_names: list[str]
    cleaned_df: pd.DataFrame          # Full original columns for surviving rows (imputed & outlier-treated)
    encoded_df: pd.DataFrame          # Unscaled numeric/encoded matrix used for inverse stats
    X_scaled: np.ndarray              # Scaled matrix (pre-PCA)
    X_model: np.ndarray               # Final matrix used for clustering (PCA if enabled, else X_scaled)
    pca_coords: np.ndarray            # Always 2D/3D PCA coordinates for plotting
    pca_explained: list[float]
    fill_values: dict[str, Any] = field(default_factory=dict)
    clip_bounds: dict[str, tuple[float, float]] = field(default_factory=dict)
    label_encoders: dict[str, LabelEncoder] = field(default_factory=dict)
    scaler_obj: Any = None
    pca_obj: Optional[PCA] = None
    summary: dict[str, Any] = field(default_factory=dict)


def _stats_snapshot(df: pd.DataFrame, numeric_cols: list[str]) -> list[dict[str, Any]]:
    stats = []
    for col in numeric_cols:
        s = pd.to_numeric(df[col], errors="coerce").dropna()
        if len(s) == 0:
            continue
        q1, q3 = float(s.quantile(0.25)), float(s.quantile(0.75))
        iqr = q3 - q1
        outliers = int(((s < q1 - 1.5 * iqr) | (s > q3 + 1.5 * iqr)).sum()) if iqr > 0 else 0
        stats.append(
            {
                "feature": col,
                "mean": safe_float(s.mean(), 2),
                "median": safe_float(s.median(), 2),
                "std": safe_float(s.std(), 2),
                "min": safe_float(s.min(), 2),
                "max": safe_float(s.max(), 2),
                "missing": int(df[col].isna().sum()),
                "outliers": outliers,
            }
        )
    return stats


def run_preprocessing(df: pd.DataFrame, config: dict[str, Any]) -> PreprocessArtifacts:
    work = df.copy()
    raw_rows = len(work)
    raw_missing = int(work.isna().sum().sum())
    raw_dups = int(work.duplicated().sum())

    # 1. Feature selection
    selected = [c for c in config.get("selected_features", []) if c in work.columns]
    if len(selected) < 2:
        selected = get_default_features(work)

    numeric_features = [c for c in selected if pd.api.types.is_numeric_dtype(work[c])]
    categorical_features = [c for c in selected if c not in numeric_features]

    before_stats = _stats_snapshot(work, numeric_features)

    # 2. Remove duplicates
    dups_removed = 0
    if config.get("remove_duplicates", True):
        before_len = len(work)
        work = work.drop_duplicates().reset_index(drop=True)
        dups_removed = before_len - len(work)

    # 3. Missing value handling
    missing_strategy = config.get("missing_strategy", "median")
    fill_values: dict[str, Any] = {}
    rows_dropped_missing = 0
    if missing_strategy == "drop":
        before_len = len(work)
        work = work.dropna(subset=selected).reset_index(drop=True)
        rows_dropped_missing = before_len - len(work)
    else:
        for col in work.columns:
            if work[col].isna().sum() == 0:
                continue
            if pd.api.types.is_numeric_dtype(work[col]):
                s = pd.to_numeric(work[col], errors="coerce")
                if missing_strategy == "mean":
                    val = float(s.mean()) if not s.dropna().empty else 0.0
                elif missing_strategy == "mode":
                    modes = s.mode()
                    val = float(modes.iloc[0]) if not modes.empty else 0.0
                else:
                    val = float(s.median()) if not s.dropna().empty else 0.0
                fill_values[col] = val
                work[col] = s.fillna(val)
            else:
                modes = work[col].mode()
                val = str(modes.iloc[0]) if not modes.empty else "Unknown"
                fill_values[col] = val
                work[col] = work[col].fillna(val)

    # Capture defaults for numeric columns even if they had no missing values
    for col in numeric_features:
        if col not in fill_values:
            s = pd.to_numeric(work[col], errors="coerce").dropna()
            fill_values[col] = float(s.median()) if not s.empty else 0.0
    for col in categorical_features:
        if col not in fill_values:
            modes = work[col].dropna().mode()
            fill_values[col] = str(modes.iloc[0]) if not modes.empty else "Unknown"

    # 4. Outlier handling on selected numeric features
    outlier_strategy = config.get("outlier_strategy", "iqr_clip")
    threshold = float(config.get("outlier_threshold", 1.5))
    clip_bounds: dict[str, tuple[float, float]] = {}
    outliers_handled = 0
    rows_dropped_outliers = 0

    if outlier_strategy != "none" and numeric_features:
        drop_mask = pd.Series(False, index=work.index)
        for col in numeric_features:
            s = pd.to_numeric(work[col], errors="coerce")
            if outlier_strategy in ("iqr_clip", "iqr_drop"):
                q1, q3 = float(s.quantile(0.25)), float(s.quantile(0.75))
                iqr = q3 - q1
                if iqr <= 0:
                    continue
                low, high = q1 - threshold * iqr, q3 + threshold * iqr
            else:  # zscore_clip
                mu, sd = float(s.mean()), float(s.std())
                if sd <= 0:
                    continue
                z_thr = max(threshold, 2.0) if threshold < 2.0 else threshold
                low, high = mu - z_thr * sd, mu + z_thr * sd

            mask_out = (s < low) | (s > high)
            outliers_handled += int(mask_out.sum())
            clip_bounds[col] = (float(low), float(high))
            if outlier_strategy == "iqr_drop":
                drop_mask = drop_mask | mask_out
            else:
                work[col] = s.clip(lower=low, upper=high)

        if outlier_strategy == "iqr_drop" and drop_mask.any():
            before_len = len(work)
            work = work.loc[~drop_mask].reset_index(drop=True)
            rows_dropped_outliers = before_len - len(work)

    after_stats = _stats_snapshot(work, numeric_features)

    # 5. Categorical encoding
    encoding = config.get("categorical_encoding", "label")
    encoded_parts = []
    if numeric_features:
        encoded_parts.append(work[numeric_features].apply(pd.to_numeric, errors="coerce").fillna(0.0))

    label_encoders: dict[str, LabelEncoder] = {}
    used_cats: list[str] = []
    if categorical_features and encoding != "drop":
        used_cats = list(categorical_features)
        if encoding == "label":
            cat_df = pd.DataFrame(index=work.index)
            for col in categorical_features:
                le = LabelEncoder()
                cat_df[col] = le.fit_transform(work[col].astype(str))
                label_encoders[col] = le
            encoded_parts.append(cat_df)
        elif encoding == "onehot":
            oh = pd.get_dummies(work[categorical_features].astype(str), prefix=categorical_features, dtype=float)
            encoded_parts.append(oh)

    if not encoded_parts:
        raise ValueError("No valid features available after preprocessing.")

    encoded_df = pd.concat(encoded_parts, axis=1)
    encoded_feature_names = list(encoded_df.columns)
    X_raw = encoded_df.to_numpy(dtype=float)

    # 6. Scaling
    scaler_name = config.get("scaler", "standard")
    scaler_obj = None
    if scaler_name == "standard":
        scaler_obj = StandardScaler()
        X_scaled = scaler_obj.fit_transform(X_raw)
    elif scaler_name == "minmax":
        scaler_obj = MinMaxScaler()
        X_scaled = scaler_obj.fit_transform(X_raw)
    elif scaler_name == "robust":
        scaler_obj = RobustScaler()
        X_scaled = scaler_obj.fit_transform(X_raw)
    else:
        X_scaled = X_raw.copy()

    # Replace any unexpected NaN/inf
    X_scaled = np.nan_to_num(X_scaled, nan=0.0, posinf=0.0, neginf=0.0)

    # 7. Always compute PCA coordinates (up to 3 components) for visualization
    n_vis_comp = min(3, X_scaled.shape[1], max(1, X_scaled.shape[0] - 1))
    if n_vis_comp >= 2:
        vis_pca = PCA(n_components=n_vis_comp, random_state=42)
        vis_coords = vis_pca.fit_transform(X_scaled)
        pca_explained = [round(float(v) * 100, 2) for v in vis_pca.explained_variance_ratio_]
    else:
        vis_coords = np.column_stack([X_scaled[:, 0], np.zeros(len(X_scaled))])
        pca_explained = [100.0, 0.0]

    # 8. Optional PCA dimensionality reduction for clustering
    use_pca = bool(config.get("use_pca", False))
    pca_obj: Optional[PCA] = None
    if use_pca and X_scaled.shape[1] >= 2:
        n_comp = max(2, min(int(config.get("pca_components", 2)), X_scaled.shape[1]))
        pca_obj = PCA(n_components=n_comp, random_state=42)
        X_model = pca_obj.fit_transform(X_scaled)
        output_feature_names = [f"PC{i + 1}" for i in range(n_comp)]
        model_explained = [round(float(v) * 100, 2) for v in pca_obj.explained_variance_ratio_]
    else:
        X_model = X_scaled.copy()
        output_feature_names = list(encoded_feature_names)
        model_explained = pca_explained

    # Correlation matrix on numeric/encoded columns (cap at 12 for UI readability)
    corr_cols = encoded_feature_names[:12]
    corr_df = encoded_df[corr_cols].corr().fillna(0.0)
    correlation_matrix = {
        "labels": corr_cols,
        "matrix": [[round(float(v), 3) for v in row] for row in corr_df.to_numpy()],
    }

    # Scaled preview rows (first 15)
    preview_cols = output_feature_names[:12]
    preview_rows = []
    for i in range(min(15, X_model.shape[0])):
        row_obj: dict[str, Any] = {"_row": i + 1}
        if "CustomerID" in work.columns:
            row_obj["CustomerID"] = str(work.iloc[i]["CustomerID"])
        for j, col in enumerate(preview_cols):
            row_obj[col] = round(float(X_model[i, j]), 4)
        preview_rows.append(row_obj)

    summary = {
        "config": {
            **config,
            "selected_features": selected,
            "numeric_features": numeric_features,
            "categorical_features": used_cats,
        },
        "raw_rows": raw_rows,
        "clean_rows": int(len(work)),
        "raw_missing": raw_missing,
        "clean_missing": int(work[selected].isna().sum().sum()),
        "raw_duplicates": raw_dups,
        "duplicates_removed": dups_removed,
        "rows_dropped_missing": rows_dropped_missing,
        "outliers_handled": outliers_handled,
        "rows_dropped_outliers": rows_dropped_outliers,
        "encoded_feature_names": encoded_feature_names,
        "output_feature_names": output_feature_names,
        "feature_count_before": len(selected),
        "feature_count_after": len(output_feature_names),
        "pca_explained_variance": model_explained,
        "pca_total_variance": round(sum(model_explained), 2),
        "vis_pca_explained": pca_explained,
        "before_stats": before_stats,
        "after_stats": after_stats,
        "correlation": correlation_matrix,
        "scaled_preview": preview_rows,
        "preview_columns": preview_cols,
    }

    return PreprocessArtifacts(
        config=summary["config"],
        selected_features=selected,
        numeric_features=numeric_features,
        categorical_features=used_cats,
        encoded_feature_names=encoded_feature_names,
        output_feature_names=output_feature_names,
        cleaned_df=work,
        encoded_df=encoded_df,
        X_scaled=X_scaled,
        X_model=X_model,
        pca_coords=vis_coords,
        pca_explained=pca_explained,
        fill_values=fill_values,
        clip_bounds=clip_bounds,
        label_encoders=label_encoders,
        scaler_obj=scaler_obj,
        pca_obj=pca_obj,
        summary=summary,
    )


def transform_single_customer(artifacts: PreprocessArtifacts, raw_values: dict[str, Any]) -> np.ndarray:
    """Transform a single customer feature dict through the exact fitted preprocessing pipeline."""
    row: dict[str, float] = {}
    for col in artifacts.numeric_features:
        val = raw_values.get(col, artifacts.fill_values.get(col, 0.0))
        try:
            f = float(val)
            if np.isnan(f) or np.isinf(f):
                f = float(artifacts.fill_values.get(col, 0.0))
        except Exception:
            f = float(artifacts.fill_values.get(col, 0.0))
        if col in artifacts.clip_bounds:
            lo, hi = artifacts.clip_bounds[col]
            f = float(np.clip(f, lo, hi))
        row[col] = f

    encoding = artifacts.config.get("categorical_encoding", "label")
    if encoding == "label":
        for col in artifacts.categorical_features:
            le = artifacts.label_encoders.get(col)
            raw_cat = str(raw_values.get(col, artifacts.fill_values.get(col, "")))
            if le is not None:
                if raw_cat in le.classes_:
                    row[col] = float(le.transform([raw_cat])[0])
                else:
                    row[col] = float(le.transform([le.classes_[0]])[0])
    elif encoding == "onehot":
        for feat_name in artifacts.encoded_feature_names:
            if feat_name in artifacts.numeric_features:
                continue
            val = 0.0
            for col in artifacts.categorical_features:
                prefix = f"{col}_"
                if feat_name.startswith(prefix):
                    expected = feat_name[len(prefix):]
                    actual = str(raw_values.get(col, artifacts.fill_values.get(col, "")))
                    val = 1.0 if actual == expected else 0.0
                    break
            row[feat_name] = val

    vec = np.array([[row.get(name, 0.0) for name in artifacts.encoded_feature_names]], dtype=float)
    if artifacts.scaler_obj is not None:
        vec = artifacts.scaler_obj.transform(vec)
    vec = np.nan_to_num(vec, nan=0.0, posinf=0.0, neginf=0.0)
    if artifacts.pca_obj is not None:
        vec = artifacts.pca_obj.transform(vec)
    return vec
