"""The three unsupervised detectors and the saved model bundle.

* IsolationForest scores the scaled payment vector: few random splits isolate an unusual payment.
* LocalOutlierFactor (novelty mode) compares the local density of a payment's amount features with
  that of its 20 nearest training neighbours.
* DBSCAN clusters trailing 24-hour account profiles. DBSCAN cannot score new points, so we keep the
  training core samples. The nearest core decides the status (within or outside a neighbourhood);
  the mean distance to the 5 nearest cores is the raw context score.

The three raw scores live on different scales. Each is mapped to its empirical CDF over the
validation payments, giving a value in [0, 1]: 0.9 means "more unusual than 90% of validation
payments". None of this reads a label.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import joblib
import numpy as np
from sklearn.cluster import DBSCAN
from sklearn.ensemble import IsolationForest
from sklearn.neighbors import LocalOutlierFactor, NearestNeighbors
from sklearn.preprocessing import StandardScaler

from ml.features import CONTEXT_FEATURES, FEATURE_VERSION, PAYMENT_FEATURES

BUNDLE_FILE = "secflow_model.joblib"
METADATA_FILE = "metadata.json"
# LOF works best in a few related dimensions; the amount features gave the best validation AP.
LOF_FEATURES = ("log_amount", "amount_zscore_30d", "log_amount_to_prior_max_30d")
LOF_COLUMNS = [PAYMENT_FEATURES.index(name) for name in LOF_FEATURES]


class BundleError(RuntimeError):
    """The model bundle is missing or was trained with other feature code."""


class Preprocessor:
    """Clip each feature to its 0.5-99.5% training range, then standardise it."""

    def fit(self, matrix: np.ndarray) -> Preprocessor:
        self.lower, self.upper = np.quantile(matrix, [0.005, 0.995], axis=0)
        self.scaler = StandardScaler().fit(np.clip(matrix, self.lower, self.upper))
        return self

    def transform(self, matrix: np.ndarray) -> np.ndarray:
        return self.scaler.transform(np.clip(np.asarray(matrix, dtype=np.float64), self.lower, self.upper))


def cdf(reference: np.ndarray, raw: np.ndarray) -> np.ndarray:
    """Share of the sorted `reference` scores that are <= each raw score."""
    return np.searchsorted(reference, raw, side="right") / len(reference)


CONTEXT_NEIGHBORS = 5  # cores averaged for the raw context score, the same as DBSCAN's min_samples


@dataclass(frozen=True)
class ContextResult:
    score: float  # CDF of the mean distance to the 5 nearest cores over validation; 0 without history
    status: str  # within_context | outside_context | insufficient_history
    distance: float | None  # distance to the nearest core sample
    cluster: int | None  # cluster of the core neighbourhood the profile falls in
    nearest_cluster: int  # closest cluster, also for profiles outside every neighbourhood


class DbscanContext:
    """DBSCAN fitted on scaled 24-hour profiles; new profiles are scored against the frozen core samples."""

    def __init__(self, eps: float, min_samples: int) -> None:
        self.eps = float(eps)
        self.min_samples = int(min_samples)
        self.metric = "euclidean"
        self.reference: np.ndarray | None = None  # sorted raw scores of the validation profiles

    def fit(self, profiles: np.ndarray) -> DbscanContext:
        self.scaler = StandardScaler().fit(profiles)
        scaled = self.scaler.transform(profiles)
        labels = DBSCAN(eps=self.eps, min_samples=self.min_samples).fit(scaled)
        self.core_samples = scaled[labels.core_sample_indices_]
        self.core_labels = labels.labels_[labels.core_sample_indices_]
        self.nn = NearestNeighbors(n_neighbors=CONTEXT_NEIGHBORS).fit(self.core_samples)
        self.summary = {
            "fit_profiles": float(len(scaled)),
            "core_samples": float(len(self.core_samples)),
            "clusters": float(len(set(labels.labels_.tolist()) - {-1})),
            "noise_fraction": float(np.mean(labels.labels_ == -1)),
        }
        return self

    def _neighbours(self, profiles: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        """Nearest-core distance, nearest-core index and mean distance to the 5 nearest cores."""
        distances, indices = self.nn.kneighbors(self.scaler.transform(profiles))
        return distances[:, 0], indices[:, 0], distances.mean(axis=1)

    def raw_scores(self, profiles: np.ndarray) -> np.ndarray:
        return self._neighbours(profiles)[2]

    def set_reference(self, raw: np.ndarray) -> None:
        """Freeze the validation raw scores that the CDF mapping compares new profiles with."""
        self.reference = np.sort(np.asarray(raw, dtype=np.float64))

    def score(self, profiles: np.ndarray, statuses: list[str]) -> list[ContextResult]:
        if self.reference is None:
            raise BundleError("The DBSCAN context has no score reference; retrain the model.")
        nearest, indices, raw = self._neighbours(profiles)
        mapped = cdf(self.reference, raw)
        results = []
        for distance, index, score, status in zip(nearest, indices, mapped, statuses, strict=True):
            cluster = int(self.core_labels[index])
            if status != "ok":  # fewer than three earlier payments: no profile to compare
                results.append(ContextResult(0.0, "insufficient_history", None, None, cluster))
            elif distance <= self.eps:
                results.append(ContextResult(float(score), "within_context", float(distance), cluster, cluster))
            else:
                results.append(ContextResult(float(score), "outside_context", float(distance), None, cluster))
        return results


@dataclass(frozen=True)
class Components:
    if_raw: float
    if_score: float
    lof_raw: float
    lof_score: float
    context: ContextResult


@dataclass
class ModelBundle:
    preprocessor: Preprocessor
    isolation_forest: IsolationForest
    lof: LocalOutlierFactor
    dbscan: DbscanContext
    if_reference: np.ndarray  # sorted raw IF scores of the validation payments
    lof_reference: np.ndarray
    metadata: dict[str, Any]

    @property
    def version(self) -> str:
        return str(self.metadata["model_version"])

    def raw_scores(self, payment: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        """Raw IF and LOF scores, inverted so that higher means more unusual."""
        x = self.preprocessor.transform(payment)
        return -self.isolation_forest.score_samples(x), -self.lof.score_samples(x[:, LOF_COLUMNS])

    def score_batch(self, payment: np.ndarray, context: np.ndarray, statuses: list[str]) -> list[Components]:
        if_raw, lof_raw = self.raw_scores(payment)
        if_score, lof_score = cdf(self.if_reference, if_raw), cdf(self.lof_reference, lof_raw)
        contexts = self.dbscan.score(context, statuses)
        return [Components(float(if_raw[i]), float(if_score[i]), float(lof_raw[i]), float(lof_score[i]), contexts[i])
                for i in range(len(contexts))]

    def save(self, directory: Path) -> None:
        directory.mkdir(parents=True, exist_ok=True)
        joblib.dump(self, directory / BUNDLE_FILE, compress=3)
        (directory / METADATA_FILE).write_text(json.dumps(self.metadata, indent=2) + "\n")


def load_bundle(directory: Path) -> ModelBundle:
    path = directory / BUNDLE_FILE
    if not path.exists():
        raise BundleError(f"Model bundle not found at {path}. Run `python -m backend.cli train`.")
    bundle = joblib.load(path)
    meta = bundle.metadata
    if (meta["feature_version"] != FEATURE_VERSION or tuple(meta["payment_features"]) != PAYMENT_FEATURES
            or tuple(meta["context_features"]) != CONTEXT_FEATURES):
        raise BundleError("The model bundle was trained with different feature code; retrain it.")
    return bundle
