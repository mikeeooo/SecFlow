# SecFlow evaluation report

Generated 2026-11-30T19:58:04Z · model `secflow-sk-3.0-2d7b996fe1` · policy `secflow-evidence-first-3.1.0+f46b3943`

> Synthetic final-test file storage/test.json (days 86-100, 15,000 assessed MIA instant payments in MDL). Results describe this generated data only; they are not evidence of real-world detection.

Thresholds chosen on validation and frozen before test: **Verify ≥ 51**, **Block ≥ 95** with at least two corroborating rule families.

## Decisions on the final test period

| View | Precision | Recall | F1 | FPR | TP | FP | FN | TN |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| With evidence · Verify or Block | 37.2% | 80.6% | 0.509 | 3.35% | 290 | 490 | 70 | 14150 |
| With evidence · Block only | 100.0% | 17.2% | 0.294 | 0.00% | 62 | 0 | 298 | 14640 |
| Model + rules only · Verify or Block | 36.9% | 79.7% | 0.505 | 3.35% | 287 | 490 | 73 | 14150 |
| Model + rules only · Block only | 100.0% | 11.7% | 0.209 | 0.00% | 42 | 0 | 318 | 14640 |

Verify rate 4.79% · block rate 0.41% · legitimate false-block rate 0.000% · 62 blocks.
95% intervals (Wilson score interval; it treats payments as independent, so it is too narrow for fraud that arrives in campaigns): recall [0.7615, 0.8431], precision [0.3386, 0.4063], verify rate [0.0446, 0.0514].

## Components alone

| Component | Threshold | Precision | Recall | FPR | Average precision | ROC AUC |
|---|---:|---:|---:|---:|---:|---:|
| isolation_forest | 0.950 | 22.9% | 63.1% | 5.23% | 0.495 | 0.937 |
| lof | 0.950 | 4.4% | 10.3% | 5.49% | 0.051 | 0.574 |
| dbscan | 0.950 | 8.5% | 14.4% | 3.82% | 0.063 | 0.705 |
| rules | 0.150 | 34.0% | 86.1% | 4.11% | 0.675 | 0.960 |
| combined risk score | — | — | — | — | 0.685 | 0.970 |

## Recall per fraud type

| Fraud type | Test only | Payments | Verify or Block | Block | Evidence block | Model + rules only |
|---|---|---:|---:|---:|---:|---:|
| account_takeover_phishing |  | 30 | 80.0% | 43.3% | 0.0% | 80.0% |
| sim_swap_takeover |  | 30 | 100.0% | 53.3% | 10.0% | 100.0% |
| vishing_impersonation |  | 30 | 80.0% | 6.7% | 3.3% | 80.0% |
| request_to_pay_scam |  | 30 | 100.0% | 26.7% | 26.7% | 100.0% |
| marketplace_scam |  | 30 | 80.0% | 13.3% | 13.3% | 73.3% |
| investment_scam |  | 30 | 46.7% | 0.0% | 0.0% | 46.7% |
| romance_scam |  | 30 | 43.3% | 3.3% | 3.3% | 40.0% |
| money_mule |  | 30 | 100.0% | 10.0% | 10.0% | 100.0% |
| limit_structuring |  | 30 | 100.0% | 3.3% | 0.0% | 100.0% |
| coordinated_beneficiary |  | 30 | 100.0% | 43.3% | 10.0% | 100.0% |
| qr_code_tampering | yes | 30 | 100.0% | 3.3% | 3.3% | 100.0% |
| invoice_redirect | yes | 30 | 36.7% | 0.0% | 0.0% | 36.7% |

## Unusual but legitimate payments

| Anomaly type | Payments | Verify or Block | Block |
|---|---:|---:|---:|
| business_settlement | 29 | 24.1% | 0.0% |
| diaspora_remittance_spend | 44 | 54.5% | 0.0% |
| group_payment_new_payee | 113 | 58.4% | 0.0% |
| holiday_spike | 53 | 32.1% | 0.0% |
| household_repeat_payments | 106 | 5.7% | 0.0% |
| legit_alias_change | 20 | 35.0% | 0.0% |
| limit_increase_then_large_payment | 18 | 88.9% | 0.0% |
| near_limit_planned_purchase | 30 | 100.0% | 0.0% |
| new_device_legit | 37 | 51.4% | 0.0% |
| new_merchant_qr | 18 | 0.0% | 0.0% |
| night_payment | 23 | 0.0% | 0.0% |
| payroll_burst | 106 | 10.4% | 0.0% |
| salary_day_spike | 99 | 1.0% | 0.0% |
| travel_abroad | 54 | 40.7% | 0.0% |

## Subsets

| Subset | Requests | Fraud | Recall (V or B) | Legit review rate | Legit false-block rate |
|---|---:|---:|---:|---:|---:|
| Unusual legitimate | 750 | 0 | n/a | 30.13% | 0.000% |
| Routine legitimate | 13,890 | 0 | n/a | 1.90% | 0.000% |
| Cold-start accounts | 678 | 30 | 100.0% | 16.20% | 0.000% |
| Existing accounts | 14,322 | 330 | 78.8% | 2.75% | 0.000% |
| Test-only fraud types | 60 | 60 | 68.3% | n/a | n/a |

## Evidence channel

24 confirmed-evidence blocks (24 fraud, 0 legitimate). Model and rules flagged 79.2% of the 336 fraud payments without evidence.

## Goals

- Legitimate false-block rate <= 0.1%: measured 0.0000, **met**
- Verify rate <= 5%: measured 0.0479, **met**
- Block precision >= 99%: measured 1.0000, **not established** (Fewer than 100 predicted blocks: the sample cannot establish 99% precision either way.)

## Latency

300 single payments: mean 4.608 ms, p95 4.734 ms, p99 4.945 ms.

Scores are anomaly-risk indices, not probabilities of fraud.
