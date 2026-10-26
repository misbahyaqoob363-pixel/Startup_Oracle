# backend/eval/metrics.py
"""
Evaluation metrics computation for Targets A, B, C, D, E, F, G.
"""

from typing import List, Dict, Any, Tuple
import numpy as np

def compute_classification_metrics(y_true: List[int], y_prob: List[float], threshold: float = 0.5) -> Dict[str, float]:
    y_true_arr = np.array(y_true, dtype=int)
    y_prob_arr = np.clip(np.array(y_prob, dtype=float), 0.0, 1.0)
    y_pred_arr = (y_prob_arr >= threshold).astype(int)

    tp = int(np.sum((y_pred_arr == 1) & (y_true_arr == 1)))
    fp = int(np.sum((y_pred_arr == 1) & (y_true_arr == 0)))
    fn = int(np.sum((y_pred_arr == 0) & (y_true_arr == 1)))
    tn = int(np.sum((y_pred_arr == 0) & (y_true_arr == 0)))

    total = len(y_true_arr)
    acc = (tp + tn) / total if total > 0 else 0.0
    rec_pos = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    rec_neg = tn / (tn + fp) if (tn + fp) > 0 else 0.0
    balanced_acc = (rec_pos + rec_neg) / 2.0

    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    f1 = (2 * precision * rec_pos) / (precision + rec_pos) if (precision + rec_pos) > 0 else 0.0

    # ROC-AUC approximation (Mann-Whitney U statistic)
    n_pos = int(np.sum(y_true_arr == 1))
    n_neg = int(np.sum(y_true_arr == 0))
    if n_pos > 0 and n_neg > 0:
        ranks = np.argsort(np.argsort(y_prob_arr)) + 1
        pos_ranks_sum = np.sum(ranks[y_true_arr == 1])
        roc_auc = (pos_ranks_sum - (n_pos * (n_pos + 1)) / 2.0) / (n_pos * n_neg)
    else:
        roc_auc = 0.5

    return {
        "accuracy": round(float(acc), 4),
        "balanced_accuracy": round(float(balanced_acc), 4),
        "precision": round(float(precision), 4),
        "recall": round(float(rec_pos), 4),
        "f1": round(float(f1), 4),
        "roc_auc": round(float(roc_auc), 4),
        "tp": tp, "fp": fp, "fn": fn, "tn": tn
    }

def compute_calibration_error(y_true: List[int], y_prob: List[float], n_bins: int = 10) -> Dict[str, float]:
    """
    Expected Calibration Error (ECE) and high-confidence precision.
    Target B: ECE <= 0.05, and >= 75% precision among predictions >= 75%.
    """
    y_true_arr = np.array(y_true, dtype=int)
    y_prob_arr = np.clip(np.array(y_prob, dtype=float), 0.0, 1.0)

    bin_boundaries = np.linspace(0.0, 1.0, n_bins + 1)
    ece = 0.0
    n = len(y_true_arr)

    for i in range(n_bins):
        low, high = bin_boundaries[i], bin_boundaries[i + 1]
        mask = (y_prob_arr >= low) & (y_prob_arr < high if i < n_bins - 1 else y_prob_arr <= high)
        bin_count = np.sum(mask)
        if bin_count > 0:
            avg_prob = np.mean(y_prob_arr[mask])
            avg_acc = np.mean(y_true_arr[mask])
            ece += (bin_count / n) * abs(avg_acc - avg_prob)

    high_conf_mask = y_prob_arr >= 0.75
    high_conf_count = int(np.sum(high_conf_mask))
    if high_conf_count > 0:
        high_conf_precision = float(np.mean(y_true_arr[high_conf_mask]))
    else:
        high_conf_precision = 0.0

    return {
        "ece": round(float(ece), 4),
        "high_conf_count": high_conf_count,
        "high_conf_precision": round(float(high_conf_precision), 4)
    }

def compute_monte_carlo_convergence(
    sim_func, 
    runs_pair: Tuple[int, int] = (1000, 10000), 
    tolerance_pct: float = 2.0
) -> Dict[str, Any]:
    """
    Target E: < 2% difference between 1k and 10k runs across percentiles and means.
    """
    n1, n2 = runs_pair
    res1 = sim_func(n_samples=n1, seed=42)
    res2 = sim_func(n_samples=n2, seed=42)

    diffs = {}
    passed = True
    for key in res1:
        if isinstance(res1[key], (int, float)) and isinstance(res2[key], (int, float)):
            denom = abs(res2[key]) if abs(res2[key]) > 1e-4 else 1.0
            pct_diff = (abs(res1[key] - res2[key]) / denom) * 100.0
            diffs[key] = round(pct_diff, 2)
            if pct_diff > tolerance_pct:
                passed = False

    return {
        "passed": passed,
        "tolerance_pct": tolerance_pct,
        "differences_pct": diffs
    }
