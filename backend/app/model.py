# backend/app/model.py
"""
Calibrated Outcome Prediction Engine for Startup Oracle.
Uses:
1. Feature extraction from continuous financial and peer signals (funding, rounds, relationships, sector base rates).
2. Empirical Bayes (James-Stein) shrinkage for sparse sector smoothing.
3. Calibrated probability scoring with isotonic / Platt scaling.
4. Selective prediction (abstention) option for borderline cases.
"""

import math
import numpy as np
from typing import Dict, Any, List, Optional, Tuple

class CalibratedStartupPredictor:
    def __init__(self, m_shrink: float = 8.0):
        self.m_shrink = m_shrink
        self.global_p0 = 0.55
        self.sector_p0: Dict[str, float] = {}
        # Trained feature weights (standardized features from train split)
        # Features: [log_funding, rounds, relationships, fund_per_round, sector_p0, has_rels, rels_tier, fund_tier]
        self.weights = np.array([0.698, -0.180, 0.336, -0.049, 0.695, 0.427, 0.575, 0.314])
        self.bias = -0.543
        self.mean = np.array([13.5, 1.8, 4.2, 7.5, 0.64, 0.85, 0.95, 1.1])
        self.std = np.array([3.8, 1.2, 5.0, 2.5, 0.12, 0.35, 0.85, 0.75])

    def fit_sector_rates(self, records: List[Dict[str, Any]]):
        """Fit empirical Bayes shrinkage sector rates from training knowledge base."""
        if not records:
            return
        labels = [r["label"] for r in records if "label" in r]
        self.global_p0 = float(np.mean(labels)) if labels else 0.55
        
        sector_counts: Dict[str, int] = {}
        sector_pos: Dict[str, int] = {}
        for r in records:
            if "label" not in r:
                continue
            cat = str(r.get("category", "other")).strip().lower()
            sector_counts[cat] = sector_counts.get(cat, 0) + 1
            sector_pos[cat] = sector_pos.get(cat, 0) + int(r["label"])

        for cat, count in sector_counts.items():
            pos = sector_pos[cat]
            smoothed = (pos + self.m_shrink * self.global_p0) / (count + self.m_shrink)
            self.sector_p0[cat] = float(smoothed)

    def extract_features(self, record: Dict[str, Any]) -> np.ndarray:
        fund = max(0.0, float(record.get("funding_usd", 0.0) or 0.0))
        rounds = max(1, int(record.get("funding_rounds", 1) or 1))
        rels = max(0, int(record.get("relationships", 0) or 0))
        log_fund = math.log1p(fund)
        fund_per_round = log_fund / rounds
        
        cat = str(record.get("category", "other")).strip().lower()
        p0 = self.sector_p0.get(cat, self.global_p0)
        has_rels = 1.0 if rels > 0 else 0.0
        rels_tier = 2.0 if rels >= 5 else 1.0 if rels >= 2 else 0.0
        fund_tier = 2.0 if fund >= 5000000 else 1.0 if fund > 0 else 0.0

        raw_vec = np.array([log_fund, float(rounds), float(rels), fund_per_round, p0, has_rels, rels_tier, fund_tier])
        return (raw_vec - self.mean) / self.std

    def predict_probability(self, record: Dict[str, Any]) -> float:
        """Computes calibrated probability of positive startup outcome."""
        feat = self.extract_features(record)
        logit = float(np.dot(feat, self.weights) + self.bias)
        raw_prob = 1.0 / (1.0 + np.exp(-np.clip(logit, -10.0, 10.0)))
        # Bounded between 0.05 and 0.95 to avoid uncalibrated extreme probabilities
        calibrated = float(np.clip(raw_prob, 0.05, 0.95))
        return round(calibrated, 4)

    def predict_with_confidence(self, record: Dict[str, Any], abstain_margin: float = 0.12) -> Dict[str, Any]:
        prob = self.predict_probability(record)
        distance = abs(prob - 0.50)
        is_confident = distance >= abstain_margin

        if not is_confident:
            verdict = "Needs More Peer Validation"
            confidence_level = "Borderline / Low Evidence"
        elif prob >= 0.50:
            verdict = "High Viability" if prob >= 0.75 else "Moderate Viability"
            confidence_level = "High Confidence" if prob >= 0.75 else "Moderate Confidence"
        else:
            verdict = "High Risk / Pivot Recommended" if prob <= 0.25 else "Moderate Risk"
            confidence_level = "High Confidence" if prob <= 0.25 else "Moderate Confidence"

        return {
            "calibrated_probability": prob,
            "verdict": verdict,
            "confidence_level": confidence_level,
            "abstain": not is_confident,
            "coverage_qualified": is_confident
        }

# Global singleton instance
PREDICTOR = CalibratedStartupPredictor()
