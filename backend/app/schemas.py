"""Pydantic request schemas for the Customer Segmentation API."""
from __future__ import annotations

from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


class GenerateDatasetRequest(BaseModel):
    name: str = Field(default="Synthetic Retail Cohort", min_length=1, max_length=120)
    n_samples: int = Field(default=300, ge=50, le=5000)
    n_segments: int = Field(default=5, ge=3, le=6)
    seed: int = Field(default=42, ge=0, le=999999)
    missing_rate: float = Field(default=0.0, ge=0.0, le=0.25)
    outlier_rate: float = Field(default=0.0, ge=0.0, le=0.15)
    include_duplicates: bool = Field(default=False)
    activate: bool = Field(default=True)


class PreprocessRequest(BaseModel):
    selected_features: list[str] = Field(default_factory=list)
    missing_strategy: Literal["median", "mean", "mode", "drop"] = "median"
    remove_duplicates: bool = True
    outlier_strategy: Literal["none", "iqr_clip", "iqr_drop", "zscore_clip"] = "iqr_clip"
    outlier_threshold: float = Field(default=1.5, ge=0.5, le=5.0)
    categorical_encoding: Literal["label", "onehot", "drop"] = "label"
    scaler: Literal["standard", "minmax", "robust", "none"] = "standard"
    use_pca: bool = False
    pca_components: int = Field(default=2, ge=2, le=10)


class KMeansRequest(BaseModel):
    k: int = Field(default=5, ge=2, le=10)
    auto_k: bool = False
    k_min: int = Field(default=2, ge=2, le=8)
    k_max: int = Field(default=10, ge=3, le=12)
    init: Literal["k-means++", "random"] = "k-means++"
    n_init: int = Field(default=15, ge=1, le=50)
    max_iter: int = Field(default=300, ge=50, le=1000)
    random_state: int = Field(default=42, ge=0, le=999999)


class HierarchicalRequest(BaseModel):
    k: int = Field(default=5, ge=2, le=10)
    linkage: Literal["ward", "complete", "average", "single"] = "ward"
    metric: Literal["euclidean", "manhattan", "cosine"] = "euclidean"
    k_min: int = Field(default=2, ge=2, le=8)
    k_max: int = Field(default=10, ge=3, le=12)


class CompareRequest(BaseModel):
    k: int = Field(default=5, ge=2, le=10)
    kmeans_init: Literal["k-means++", "random"] = "k-means++"
    n_init: int = Field(default=15, ge=1, le=50)
    max_iter: int = Field(default=300, ge=50, le=1000)
    random_state: int = Field(default=42, ge=0, le=999999)
    linkage: Literal["ward", "complete", "average", "single"] = "ward"
    metric: Literal["euclidean", "manhattan", "cosine"] = "euclidean"


class PredictCustomerRequest(BaseModel):
    features: dict[str, Any]
    algorithm: Literal["kmeans", "hierarchical"] = "kmeans"
