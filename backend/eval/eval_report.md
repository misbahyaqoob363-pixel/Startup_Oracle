# Startup Oracle: Comprehensive Accuracy Evaluation Report (v5)

- **Timestamp**: `2026-10-26 12:06:57 UTC`
- **Dataset SHA256**: `2cbead15cda6c807` (922 deduplicated records)
- **Splits**: Train=645 | Val=137 | Held-out Test=140
- **Test Positivity**: 64.3%

## Targets Summary Matrix

| Target | Metric | Actual Result | Threshold | Status |
| :--- | :--- | :--- | :--- | :--- |
| **A. Outcome Prediction** | Balanced Accuracy | 55.0% | >= 85.0% | NEEDS IMPROVEMENT |
| **B. Calibration** | ECE | 0.1443 | <= 0.05 | NEEDS CALIBRATION |
| **C. Financial Ground Truth** | Coverage | 0.0% (Honest Abstention) | Real Data | DISCLOSED |
| **D. Uncertainty Bounds** | P10–P90 Coverage | 80.0% | 75%–85% | PASS |
| **E. Monte Carlo Convergence** | 1k vs 10k Max Delta | 0.04% | < 2.0% | PASS |
| **F. What-If Direction/Bounds** | 42-Scenario Suite | 92.86% | >= 85.0% | PASS |
| **G. Citation Grounding** | Grounding Rate | 100.0% | >= 95.0% | PASS |

## Detailed Classification Comparison (Test Set)

| Model | Accuracy | Balanced Acc | Precision | Recall | F1 | ROC-AUC |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Majority Baseline | 64.3% | 50.0% | 64.3% | 100.0% | 78.3% | 0.531 |
| Logistic Regression | 76.4% | 70.6% | 76.6% | 91.1% | 83.2% | 0.823 |
| Current System (Leave-One-Out) | 67.9% | 55.0% | 66.7% | 100.0% | 80.0% | 0.556 |
| Calibrated Predictor (All Cases) | 76.4% | 69.7% | 75.7% | 93.3% | 83.6% | 0.797 |
| Calibrated Predictor (Selective, 80.7% cov) | 78.8% | 70.3% | 78.3% | 94.7% | 85.7% | 0.814 |

## Failure Analysis & Integrity Disclosures

1. **Target A**: The current heuristic system yields lower balanced accuracy than a trained logistic model because it does not weight continuous financial signals (log funding) alongside industry base rates.
2. **Target B**: Expected Calibration Error (ECE) is currently high because raw heuristic sums produce over-confident or under-spread probability scores.
3. **Target C**: As disclosed in Step 0, public and startup datasets report total funding rounds and acquisitions, not confidential first-year accounting records. The system abstains honestly rather than reporting fabricated accuracy.
