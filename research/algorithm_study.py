"""Algorithm study: ablation, weight search, LOF diagnosis and a graded DBSCAN score.

Read-only research on the frozen model bundle. Nothing in the running app changes.

Protocol (same discipline as `ml.training` / `ml.evaluation`):
* every choice (thresholds, weights, LOF variant) is made on VALIDATION (days 71-80);
* TEST (days 81-100) is only used to report the configuration chosen on validation;
* the decision path is model + rules only (no confirmed-evidence channel), exactly like the
  operating-point search, so differences come from the algorithms alone.

Run:  uv run python -m research.algorithm_study
"""

from __future__ import annotations

import itertools
import json
import time
from pathlib import Path

import numpy as np
from sklearn.metrics import average_precision_score, roc_auc_score
from sklearn.neighbors import LocalOutlierFactor
from sklearn.preprocessing import StandardScaler

from config.settings import load_settings
from ml.features import CONTEXT_FEATURES, PAYMENT_FEATURES
from ml.model import load_bundle
from ml.policy import COMPONENTS, decide_arrays, load_policy
from ml.replay import replay
from ml.training import rule_scores_for, select_operating_point, unsafe_mask_for
from storage.dataset import load_dataset, load_labels, load_splits

OUT = Path(__file__).resolve().parent / "results"
VERIFY_BUDGET = 0.05
CURRENT = {"isolation_forest": 0.35, "lof": 0.25, "dbscan": 0.10, "rules": 0.30}


def ap(y, s):
    return float(average_precision_score(y, s))


def auc(y, s):
    return float(roc_auc_score(y, s))


def recall_at_budget(risk, unsafe, y, budget=VERIFY_BUDGET):
    """Fraud recall when at most `budget` of traffic may be flagged (unsafe rows are always flagged)."""
    n = len(risk)
    allow = int(np.floor(budget * n)) - int(unsafe.sum())
    safe = ~unsafe
    caught = int((y & unsafe).sum())
    if allow > 0:
        order = np.argsort(-risk[safe], kind="stable")[:allow]
        caught += int(y[safe][order].sum())
    return caught / max(1, int(y.sum()))


def mix(c, w):
    return 100.0 * sum(w[k] * c[k] for k in COMPONENTS)


def evaluate_config(name, w, val, test, policy):
    """Choose Verify/Block thresholds on validation for these weights, then report test once."""
    risk_v, risk_t = mix(val, w), mix(test, w)
    point, rep = select_operating_point(risk_v, val["families"], val["unsafe"], val["y"], policy)
    none = np.zeros(len(risk_t), dtype=bool)
    d = decide_arrays(risk_t, test["families"], test["unsafe"], none, point.verify, point.block, policy.min_families)
    y = test["y"]
    flagged, blocked = d > 0, d == 2
    return {
        "config": name,
        "weights": {k: round(v, 3) for k, v in w.items()},
        "verify_threshold": point.verify,
        "block_threshold": point.block,
        "goals_met_on_validation": point.source == "validated",
        "validation_recall_verify_or_block": rep["chosen"]["recall_verify_or_block"],
        "validation_verify_rate": rep["chosen"]["verify_rate"],
        "test_recall_verify_or_block": float((flagged & y).sum() / y.sum()),
        "test_precision_verify_or_block": float((flagged & y).sum() / max(1, flagged.sum())),
        "test_verify_rate": float((d == 1).mean()),
        "test_blocks": int(blocked.sum()),
        "test_false_blocks": int((blocked & ~y).sum()),
        "validation_ap": ap(val["y"], risk_v),
        "test_ap": ap(y, risk_t),
        "test_roc_auc": auc(y, risk_t),
        "validation_recall_at_5pct": recall_at_budget(risk_v, val["unsafe"], val["y"]),
        "test_recall_at_5pct": recall_at_budget(risk_t, test["unsafe"], y),
    }


def normalise(w):
    s = sum(w.values())
    return {k: (v / s if s else 0.0) for k, v in w.items()}


def weight_search(val, min_model_weight=0.0):
    """Simplex grid (step 0.05) ranked by validation recall at a 5% flag budget, tie-break AP.

    `min_model_weight` forces each of IF, LOF and DBSCAN to keep at least that weight, so all three
    algorithms stay in the decision. Returns the ranked grid and the top-20 average (a robust choice
    that does not trust a single winner picked from 100 validation frauds).
    """
    grid = []
    steps = np.round(np.arange(0, 1.0001, 0.05), 2)
    for a, b, c in itertools.product(steps, steps, steps):
        d = round(1 - a - b - c, 2)
        if d < -1e-9 or min(a, b, c) < min_model_weight - 1e-9:
            continue
        w = {"isolation_forest": float(a), "lof": float(b), "dbscan": float(c), "rules": float(max(d, 0))}
        rv = mix(val, w)
        grid.append((recall_at_budget(rv, val["unsafe"], val["y"]), ap(val["y"], rv), w))
    grid.sort(key=lambda g: (g[0], g[1]), reverse=True)
    top = grid[:20]
    robust = normalise({k: float(np.mean([g[2][k] for g in top])) for k in COMPONENTS})
    return grid, {k: round(v, 2) for k, v in robust.items()}


def main() -> None:
    t0 = time.perf_counter()
    settings = load_settings()
    policy = load_policy(settings.policy_path)
    bundle = load_bundle(settings.models_dir)
    dataset = load_dataset(settings.training_dir)
    splits = load_splits(settings.training_dir)
    labels = load_labels(settings.training_dir)
    keep = [rid for rid, p in splits.items() if p in ("validation", "test")]
    print("replaying 100,000 requests…", flush=True)
    res = replay(dataset, keep_facts_for=keep)
    part = np.array([splits[r] for r in res.request_ids])
    statuses = np.array(res.context_status)
    is_fraud = np.array([bool(labels[r]["is_fraud"]) for r in res.request_ids])
    scenario = np.array([labels[r]["scenario"] for r in res.request_ids])

    pre = bundle.preprocessor
    x_all = pre.transform(res.payment)
    masks = {p: part == p for p in ("train", "calibration", "validation", "test")}

    # DBSCAN distance -> graded score via the calibration-period CDF of distances (no labels)
    ctx_all = bundle.dbscan.score(res.context, list(statuses))
    dist = np.array([c.distance if c.distance is not None else np.nan for c in ctx_all])
    cal_d = np.sort(dist[masks["calibration"] & ~np.isnan(dist)])

    def graded_db(m):
        d = dist[m]
        out = np.zeros(len(d))
        ok = ~np.isnan(d)
        out[ok] = np.searchsorted(cal_d, d[ok], side="right") / len(cal_d)
        return out

    def components(p):
        m = masks[p]
        x = x_all[m]
        rules, fam = rule_scores_for(res, m, policy)
        return {
            "isolation_forest": bundle.if_mapping.transform(bundle.isolation_forest.raw_scores(x)),
            "lof": bundle.lof_mapping.transform(bundle.lof.raw_scores(x)),
            "dbscan": np.array([c.score for c, keep_ in zip(ctx_all, m, strict=True) if keep_]),
            "dbscan_graded": graded_db(m),
            "rules": rules,
            "families": fam,
            "unsafe": unsafe_mask_for(res, m, policy),
            "y": is_fraud[m],
            "scenario": scenario[m],
        }

    print("scoring validation and test…", flush=True)
    val, test = components("validation"), components("test")

    report: dict = {"protocol": __doc__.split("Run:")[0].strip()}

    # ---------- 1. Each component on its own (ranking quality) ----------
    report["components"] = {
        k: {"validation_ap": ap(val["y"], val[k]), "test_ap": ap(test["y"], test[k]),
            "test_roc_auc": auc(test["y"], test[k])}
        for k in ("isolation_forest", "lof", "dbscan", "dbscan_graded", "rules")
    }

    # ---------- 2. Ablation with the full threshold search per configuration ----------
    print("ablation…", flush=True)
    configs = {"current (0.35/0.25/0.10/0.30)": CURRENT}
    for k in COMPONENTS:
        configs[f"only {k}"] = {c: float(c == k) for c in COMPONENTS}
    for k in COMPONENTS:
        configs[f"without {k}"] = normalise({c: (0.0 if c == k else CURRENT[c]) for c in COMPONENTS})
    configs["models only (no rules)"] = normalise({**CURRENT, "rules": 0.0})
    configs["IF + rules"] = normalise({"isolation_forest": 0.35, "lof": 0.0, "dbscan": 0.0, "rules": 0.30})
    report["ablation"] = [evaluate_config(n, w, val, test, policy) for n, w in configs.items()]

    # ---------- 3. Weight search on validation (simplex, step 0.05) ----------
    print("weight search…", flush=True)
    grid, robust = weight_search(val)
    report["weight_search"] = {
        "candidates": len(grid),
        "objective": "validation fraud recall with at most 5% of traffic flagged; tie-break validation AP",
        "top10": [{"validation_recall_at_5pct": r, "validation_ap": a_, "weights": w} for r, a_, w in grid[:10]],
        "robust_top20_average": robust,
    }
    report["optimised"] = [
        evaluate_config("optimised weights (top-20 average)", normalise(robust), val, test, policy),
        evaluate_config("best single grid point", grid[0][2], val, test, policy),
    ]
    # same current weights but with the graded DBSCAN score
    val_g = {**val, "dbscan": val["dbscan_graded"]}
    test_g = {**test, "dbscan": test["dbscan_graded"]}
    report["optimised"].append(evaluate_config("current weights + graded DBSCAN", CURRENT, val_g, test_g, policy))

    # ---------- 4. Why is LOF weak? ----------
    print("LOF diagnosis…", flush=True)
    y_v = val["y"]
    uni = []
    xv = x_all[masks["validation"]]
    for j, f in enumerate(PAYMENT_FEATURES):
        s = xv[:, j]
        a_hi, a_lo = ap(y_v, s), ap(y_v, -s)
        uni.append({"feature": f, "validation_ap": max(a_hi, a_lo), "direction": "high" if a_hi >= a_lo else "low"})
    uni.sort(key=lambda u: u["validation_ap"], reverse=True)
    base_rate = float(y_v.mean())

    xtr = x_all[masks["train"]]
    lof_runs = []

    def run_lof(label, cols, k, fit, score):
        started = time.perf_counter()
        model = LocalOutlierFactor(n_neighbors=k, novelty=True, n_jobs=-1).fit(fit[:, cols])
        s = -model.score_samples(score[:, cols])
        lof_runs.append({"variant": label, "features": len(cols), "n_neighbors": k,
                         "validation_ap": ap(y_v, s), "seconds": round(time.perf_counter() - started, 1)})
        print(f"  {label} k={k}: AP={lof_runs[-1]['validation_ap']:.3f}", flush=True)

    all_cols = list(range(len(PAYMENT_FEATURES)))
    for k in (50, 200):
        run_lof("all 20 payment features (current)", all_cols, k, xtr, xv)
    top_cols = [PAYMENT_FEATURES.index(u["feature"]) for u in uni[:6]]
    for k in (50, 200):
        run_lof("top-6 most informative features", top_cols, k, xtr, xv)
    beh = [PAYMENT_FEATURES.index(f) for f in (
        "amount_zscore_30d", "log_amount_to_prior_max_30d", "velocity_ratio_24h", "new_recipient",
        "recipient_senders_24h", "log_device_age_hours", "auth_failures_24h", "log_incoming_24h")]
    for k in (50, 200, 500, 1000):
        run_lof("8 behavioural deviation features", beh, k, xtr, xv)
    for k in (500, 1000):
        run_lof("all 20 payment features (current)", all_cols, k, xtr, xv)
    # LOF on the 24h account-context vector (what DBSCAN uses)
    sc = StandardScaler().fit(res.context[masks["train"]])
    ctr, cv = sc.transform(res.context[masks["train"]]), sc.transform(res.context[masks["validation"]])
    run_lof("8 account-context features (24h profile)", list(range(len(CONTEXT_FEATURES))), 50, ctr, cv)

    report["lof_diagnosis"] = {
        "validation_base_rate": base_rate,
        "note": "AP equal to the base rate means no better than random ordering.",
        "univariate_feature_ap": uni,
        "variants": lof_runs,
    }

    # ---------- 4b. Improved components: best LOF variant (chosen on validation) + graded DBSCAN ----------
    print("improved components…", flush=True)
    best = max((r for r in lof_runs if "context" not in r["variant"]), key=lambda r: r["validation_ap"])
    cols = beh if "behavioural" in best["variant"] else (top_cols if "top-6" in best["variant"] else all_cols)
    lof2 = LocalOutlierFactor(n_neighbors=best["n_neighbors"], novelty=True, n_jobs=-1).fit(xtr[:, cols])
    cal_ref = np.sort(-lof2.score_samples(x_all[masks["calibration"]][:, cols]))

    def lof2_scores(p):
        raw = -lof2.score_samples(x_all[masks[p]][:, cols])
        return np.searchsorted(cal_ref, raw, side="right") / len(cal_ref)

    val2 = {**val, "lof": lof2_scores("validation"), "dbscan": val["dbscan_graded"]}
    test2 = {**test, "lof": lof2_scores("test"), "dbscan": test["dbscan_graded"]}
    _, robust2 = weight_search(val2)
    _, robust3 = weight_search(val2, min_model_weight=0.10)
    report["improved_components"] = {
        "lof_variant": best,
        "components": {k: {"validation_ap": ap(val2["y"], val2[k]), "test_ap": ap(test2["y"], test2[k]),
                           "test_roc_auc": auc(test2["y"], test2[k])} for k in ("lof", "dbscan")},
        "weights_free": robust2,
        "weights_all_three_algorithms_at_least_0.10": robust3,
        "results": [
            evaluate_config("improved LOF+DBSCAN, current weights", CURRENT, val2, test2, policy),
            evaluate_config("improved LOF+DBSCAN, optimised weights", normalise(robust2), val2, test2, policy),
            evaluate_config("improved, each algorithm >= 0.10", normalise(robust3), val2, test2, policy),
        ],
    }

    # ---------- 5. Per-scenario recall: current vs optimised ----------
    def per_scenario(w, v, t):
        risk_v, risk_t = mix(v, w), mix(t, w)
        point, _ = select_operating_point(risk_v, v["families"], v["unsafe"], v["y"], policy)
        d = decide_arrays(risk_t, t["families"], t["unsafe"], np.zeros(len(risk_t), bool),
                          point.verify, point.block, policy.min_families)
        return {s: float((d[t["scenario"] == s] > 0).mean()) for s in sorted(set(t["scenario"][t["y"]]))}

    report["per_scenario_test_recall"] = {
        "current": per_scenario(CURRENT, val, test),
        "optimised": per_scenario(normalise(robust), val, test),
        "improved, each algorithm >= 0.10": per_scenario(normalise(robust3), val2, test2),
    }
    report["runtime_seconds"] = round(time.perf_counter() - t0, 1)

    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "algorithm_study.json").write_text(json.dumps(report, indent=2) + "\n")
    print(f"done in {report['runtime_seconds']} s -> {OUT / 'algorithm_study.json'}")


if __name__ == "__main__":
    main()
