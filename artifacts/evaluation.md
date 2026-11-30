# SecFlow evaluation report

Generated 2026-11-30T20:31:14Z · model `secflow-sk-3.0-c666d84393` · policy `secflow-evidence-first-3.2.0+76563420`

> Synthetic final-test file storage/test.json (days 86-100, 15,000 assessed MIA instant payments in MDL). Results describe this generated data only; they are not evidence of real-world detection.

Thresholds chosen on validation and frozen before test, per account segment: personal **Verify ≥ 55**, **Block ≥ 89**, business **Verify ≥ 60**, **Block ≥ 86**. A Block needs at least two corroborating rule families. Global pair 51 / 86; the score bands below use it.

## Decisions on the final test period

| View | Precision | Recall | F1 | FPR | TP | FP | FN | TN |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| With evidence · Verify or Block | 45.7% | 72.1% | 0.560 | 2.47% | 303 | 360 | 117 | 14220 |
| With evidence · Block only | 96.9% | 30.0% | 0.458 | 0.03% | 126 | 4 | 294 | 14576 |
| Model + rules only · Verify or Block | 45.4% | 71.2% | 0.554 | 2.47% | 299 | 360 | 121 | 14220 |
| Model + rules only · Block only | 96.2% | 24.3% | 0.388 | 0.03% | 102 | 4 | 318 | 14576 |

Verify rate 3.55% · block rate 0.87% · legitimate false-block rate 0.027% · 130 blocks.
95% intervals (Wilson score interval; it treats payments as independent, so it is too narrow for fraud that arrives in campaigns): recall [0.6767, 0.7621], precision [0.4195, 0.4951], verify rate [0.0327, 0.0386].

## Components alone

| Component | Threshold | Precision | Recall | FPR | Average precision | ROC AUC |
|---|---:|---:|---:|---:|---:|---:|
| isolation_forest | 0.950 | 23.5% | 59.8% | 5.61% | 0.461 | 0.930 |
| lof | 0.950 | 6.5% | 14.0% | 5.83% | 0.049 | 0.522 |
| dbscan | 0.950 | 13.2% | 21.9% | 4.16% | 0.091 | 0.722 |
| rules | 0.150 | 33.3% | 86.0% | 4.95% | 0.676 | 0.967 |
| combined risk score | — | — | — | — | 0.673 | 0.969 |

## Recall per fraud type

| Fraud type | Test only | Payments | Verify or Block | Block | Evidence block | Model + rules only |
|---|---|---:|---:|---:|---:|---:|
| account_takeover_phishing |  | 30 | 83.3% | 83.3% | 10.0% | 83.3% |
| sim_swap_takeover |  | 30 | 100.0% | 73.3% | 16.7% | 100.0% |
| vishing_impersonation |  | 30 | 76.7% | 23.3% | 13.3% | 70.0% |
| request_to_pay_scam |  | 30 | 100.0% | 23.3% | 3.3% | 100.0% |
| marketplace_scam |  | 30 | 76.7% | 13.3% | 10.0% | 76.7% |
| investment_scam |  | 30 | 33.3% | 3.3% | 3.3% | 30.0% |
| romance_scam |  | 30 | 13.3% | 0.0% | 0.0% | 13.3% |
| money_mule |  | 30 | 86.7% | 20.0% | 20.0% | 83.3% |
| limit_structuring |  | 30 | 93.3% | 40.0% | 0.0% | 93.3% |
| coordinated_beneficiary |  | 30 | 96.7% | 60.0% | 33.3% | 96.7% |
| business_email_compromise |  | 30 | 56.7% | 0.0% | 0.0% | 56.7% |
| business_account_takeover |  | 30 | 100.0% | 80.0% | 10.0% | 100.0% |
| qr_code_tampering | yes | 30 | 86.7% | 0.0% | 0.0% | 86.7% |
| invoice_redirect | yes | 30 | 6.7% | 0.0% | 0.0% | 6.7% |

## Unusual but legitimate payments

| Anomaly type | Payments | Verify or Block | Block |
|---|---:|---:|---:|
| business_settlement | 29 | 10.3% | 0.0% |
| diaspora_remittance_spend | 38 | 31.6% | 2.6% |
| group_payment_new_payee | 118 | 43.2% | 0.0% |
| holiday_spike | 46 | 15.2% | 0.0% |
| household_repeat_payments | 96 | 3.1% | 0.0% |
| legit_alias_change | 28 | 21.4% | 0.0% |
| limit_increase_then_large_payment | 19 | 78.9% | 0.0% |
| near_limit_planned_purchase | 33 | 81.8% | 0.0% |
| new_device_legit | 39 | 33.3% | 0.0% |
| new_merchant_qr | 23 | 0.0% | 0.0% |
| night_payment | 20 | 0.0% | 0.0% |
| payroll_burst | 110 | 5.5% | 0.0% |
| salary_day_spike | 75 | 2.7% | 0.0% |
| travel_abroad | 76 | 15.8% | 0.0% |

## Subsets

| Subset | Requests | Fraud | Recall (V or B) | Legit review rate | Legit false-block rate |
|---|---:|---:|---:|---:|---:|
| Unusual legitimate | 750 | 0 | n/a | 20.80% | 0.133% |
| Routine legitimate | 13,830 | 0 | n/a | 1.45% | 0.022% |
| Cold-start accounts | 666 | 8 | 75.0% | 10.18% | 0.000% |
| Existing accounts | 14,334 | 412 | 72.1% | 2.08% | 0.029% |
| Test-only fraud types | 60 | 60 | 46.7% | n/a | n/a |

## Account segments

| Segment | Verify / Block | Requests | Fraud | Recall (V or B) | Recall (Block) | Verify rate | Verify goal | Legit false-block rate |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| personal | 55 / 89 | 8,441 | 330 | 77.0% | 30.9% | 4.75% | ≤ 5.0% | 0.037% |
| business | 60 / 86 | 6,559 | 90 | 54.4% | 26.7% | 2.01% | ≤ 1.5% | 0.015% |

## Evidence channel

36 confirmed-evidence blocks (36 fraud, 0 legitimate). Model and rules flagged 69.5% of the 384 fraud payments without evidence.

## Goals

- Legitimate false-block rate <= 0.1%: measured 0.0003, **met**
- Verify rate <= 5%: measured 0.0355, **met**
- Block precision >= 99%: measured 0.9692, **not met**

## Latency

300 single payments: mean 4.807 ms, p95 5.67 ms, p99 6.316 ms.

Scores are anomaly-risk indices, not probabilities of fraud.
