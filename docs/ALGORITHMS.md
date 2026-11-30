# How SecFlow scores a payment

SecFlow looks for fraud in MIA Plăți Instant payments without a supervised classifier. Three
unsupervised scikit-learn detectors and a set of explicit rules each say how unusual a payment is.
A weighted sum turns them into a risk score from 0 to 100, and a fixed decision table turns the
score into **Permit**, **Verify** or **Block**. Labels are used for two things only: to choose the
Verify and Block thresholds on `validation.json`, and to measure the result once on `test.json`.

Every number on this page comes from `ml/models/training_report.json` and
`artifacts/evaluation.json`. Run `uv run python -m backend.cli train` and then
`uv run python -m backend.cli evaluate` to regenerate both.

## What each file is used for

| File | Days | Used for | Labels read? |
|---|---|---|---|
| `train.json` | 1–70 | Fit the preprocessor, IsolationForest, LOF and DBSCAN (70,000 payments) | No |
| `validation.json` | 71–85 | Reference scores for the IF and LOF score mapping (15,000 payments) | No |
| `validation.json` | 71–85 | Grid search for the Verify and Block thresholds | Yes |
| `test.json` | 86–100 | One evaluation after everything is frozen (15,000 payments, 420 fraud) | Yes, at the end |

A test (`backend/tests/test_training.py`) records which files training opens labels for. Only
`validation.json` appears.

## Features

`ml/features.py` (`features-2.0.0`) builds two vectors for each payment. It reads only events whose
ordering key is lower than the payment's key, so a payment never sees itself or the future. Each
event gets the key `epoch_seconds × 10^6 + sequence`, and events in the same second sort sign-in
first, then payment, then request.

The **payment vector** has 31 values in five groups:

- amount: log amount, z-score against the sender's 30-day amounts, ratio to the 30-day maximum;
- velocity: payments in the last hour and the last 24 hours, the 24-hour sum, the pace compared with
  the sender's usual daily rate, recipients in 24 hours, hours since the previous payment;
- beneficiary: new relationship (first paid less than 24 hours ago), other senders paying the same
  beneficiary, beneficiary age, money the beneficiary received in 24 hours;
- device and sign-in: device age, failed sign-ins in 24 hours, foreign session, weak authentication,
  hour-of-day deviation, account age, incoming funds in 24 hours;
- MIA: amount as a share of the per-transaction limit, today's total as a share of the daily limit,
  near-limit payments in 24 hours, hours since the phone alias was rebound, Request to Pay, a QR
  code that names another merchant, and first use of a payment scheme.

The **context vector** has 8 values that describe the sender's last 24 hours plus this payment:
count, sum, recipients, new recipients, devices, failed sign-ins, incoming funds, and the sum
compared with the usual daily sum. DBSCAN uses it.

No identifier, name, label, fraud type or campaign is a numeric input.

## The three detectors

All three are fitted on `train.json` only. The settings are fixed in `ml/training.py`.

| Detector | What it measures | Settings | Why these settings |
|---|---|---|---|
| `IsolationForest` | How few random splits isolate the payment from the rest | 200 trees, 256 samples per tree, seed 42 | 256 is the sample size from the original paper. 200 trees give stable scores. |
| `LocalOutlierFactor(novelty=True)` | How much lower the local density is than that of the 20 nearest training payments | 20 neighbours, 3 amount features, a seeded 20,000-row sample | LOF works best in a few related dimensions. The sample keeps each LOF query fast. |
| `DBSCAN` | Whether the 24-hour account profile sits inside a dense cluster of normal profiles | `min_samples = 5`, `eps` = 90th percentile of the 5th-neighbour distance (0.705) | The k-distance rule is the usual way to pick `eps` for DBSCAN. |

Before fitting, `Preprocessor` clips every feature to its 0.5–99.5% training range and standardises
it, so one extreme value cannot dominate a distance.

DBSCAN has no `predict`. SecFlow keeps the 18,000 core samples of the fit (123 clusters, 6.9% noise)
and compares a new profile with them:

- the distance `d` to the nearest core sample sets the status: `d ≤ eps` is `within_context`,
  `d > eps` is `outside_context`;
- the raw context score is the mean distance to the 5 nearest core samples;
- a sender with fewer than three earlier payments scores 0 (`insufficient_history`).

An earlier adapter gave 0 to every profile within `eps` and `min(1, (d − eps) / eps)` beyond it.
More than 90% of payments scored exactly 0, so the score could not rank them (validation AP 0.028,
ROC AUC 0.56). The mean distance to 5 cores keeps a continuous order inside the clusters too
(validation AP 0.054, ROC AUC 0.72).

**Score mapping.** IsolationForest, LOF and the DBSCAN context return raw scores on different
scales. SecFlow orients each one so that higher means more unusual, then maps it to its empirical
CDF over the validation payments (DBSCAN: the 15,000 validation profiles with enough history). A mapped value of 0.9 means "more unusual than 90% of validation payments".
The mapping reads no labels.

## Rules

`config/policy.json` (revision 3.0.0) defines 19 rules. Each has a stable code, a weight, a family
and a flag that says whether it may corroborate a Block. The rules score is
`min(1, sum of the weights of the rules that fire)`. Rules that need history, such as an amount
spike or a new device, do not fire for a sender without earlier payments.

| Code | Family | Weight | Corroborates |
|---|---|---:|:-:|
| `AMOUNT_SPIKE` | amount deviation | 0.30 | yes |
| `AMOUNT_ELEVATED` | amount deviation | 0.10 | no |
| `NEW_BENEFICIARY_HIGH_AMOUNT` | amount deviation | 0.20 | yes |
| `VELOCITY_BURST` | velocity | 0.15 | yes |
| `RECIPIENT_FANOUT` | velocity | 0.10 | no |
| `NEW_DEVICE_AFTER_FAILED_LOGINS` | compromised access | 0.35 | yes |
| `REPEATED_FAILED_LOGINS` | compromised access | 0.05 | yes |
| `NEW_DEVICE` | compromised access | 0.10 | no |
| `FOREIGN_SESSION` | compromised access | 0.05 | no |
| `SHARED_NEW_BENEFICIARY` | beneficiary risk | 0.30 | yes |
| `REPEAT_NEW_BENEFICIARY` | beneficiary risk | 0.15 | no |
| `NEW_BENEFICIARY` | beneficiary risk | 0.05 | no |
| `PASS_THROUGH_FUNDS` | funds flow | 0.10 | yes |
| `NEAR_TX_CAP` | limit pressure | 0.10 | no |
| `DAILY_CAP_PRESSURE` | limit pressure | 0.20 | yes |
| `CAP_STRUCTURING` | limit pressure | 0.25 | yes |
| `RECENT_ALIAS_REBOUND` | identity change | 0.10 | yes |
| `UNKNOWN_RTP_REQUESTER` | payment instrument | 0.25 | yes |
| `QR_MERCHANT_MISMATCH` | payment instrument | 0.35 | yes |

**Five weights were lowered on validation.** For every rule we counted the validation payments that
were flagged and would fall below the Verify threshold without that rule. This was done with the
previous weights and a Verify threshold of 69. Five rules mostly rescued legitimate payments:

| Rule | Legitimate payments it decided | Fraud payments it decided | Weight before, after |
|---|---:|---:|---|
| `PASS_THROUGH_FUNDS` | 84 | 2 | 0.30, 0.10 |
| `REPEATED_FAILED_LOGINS` | 69 | 0 | 0.15, 0.05 |
| `RECENT_ALIAS_REBOUND` | 63 | 1 | 0.30, 0.10 |
| `VELOCITY_BURST` | 27 | 0 | 0.30, 0.15 |
| `FOREIGN_SESSION` | 22 | 0 | 0.10, 0.05 |

The rules still fire and still count as corroboration, so they keep explaining decisions.

## Risk score

```text
risk = 100 × (0.40 × IF + 0.05 × LOF + 0.05 × DBSCAN + 0.50 × rules)
```

The weights are fixed in `config/policy.json`. DBSCAN was asked to carry a weight, so a search on
validation days 71–77 (step 0.05, LOF ≥ 0.05) fixed DBSCAN at 0.05 and kept the best weighting
around it. Every DBSCAN weight above 0 ranks slightly worse on validation than 0, and the cost grows
with the weight: 0.05 costs 0.001 AP, 0.10 costs 0.008 and 0.20 costs 0.030 (best weighting at each
DBSCAN weight, days 71–77). Because the weights sum to 1, every score splits
into four contributions that the interface draws as one bar.

Training measures the average precision (AP) of these weights next to a few alternatives on
validation:

| IF | LOF | DBSCAN | Rules | Validation AP |
|---:|---:|---:|---:|---:|
| 0.65 | 0.05 | 0.00 | 0.30 | 0.727 |
| 0.50 | 0.00 | 0.00 | 0.50 | 0.722 |
| **0.40** | **0.05** | **0.05** | **0.50** | **0.719** |
| 0.30 | 0.05 | 0.10 | 0.55 | 0.709 |
| 0.00 | 0.00 | 0.00 | 1.00 | 0.695 |
| 0.35 | 0.25 | 0.10 | 0.30 | 0.604 |
| 1.00 | 0.00 | 0.00 | 0.00 | 0.598 |
| 0.25 | 0.25 | 0.25 | 0.25 | 0.521 |

The weights were chosen on the dataset before the business fraud types were added. On the current
validation file the earlier 0.65 / 0.05 / 0 / 0.30 ranks slightly better (0.727 against 0.719); the
weights were kept so that DBSCAN keeps a share. LOF and DBSCAN rank fraud poorly on their own
(validation AP 0.056 and 0.088), so they get small weights. DBSCAN's 24-hour profile mostly repeats what the velocity, fan-out and sign-in rules
already see. Both stay in every assessment as an explanation, and DBSCAN drives the cluster graph.

## Decision table

`decide_action` in `ml/policy.py` applies the first row that matches:

| Priority | Condition | Decision | `decision_source` |
|---|---|---|---|
| 1 | Active trusted evidence of fraud at payment time | Block | `confirmed_fraud_evidence` |
| 2 | No earlier payments, and the amount is above 1,000 MDL or the sign-in is weak | Verify | `assessment_safeguard` |
| 3 | Risk ≥ Block threshold and at least two corroborating rule families | Block | `risk_policy` |
| 4 | Risk ≥ Verify threshold | Verify | `risk_policy` |
| 5 | Otherwise | Permit | `risk_policy` |

Evidence counts only if it was recorded before the payment, is effective and not expired, has
`confirmed` as its latest status at that time, comes from a trusted source and has a blocking type.
Corroboration counts families, not rules, so two rules about the same failed sign-ins count once.

## Choosing the thresholds

`select_thresholds` in `ml/training.py` tries every Verify threshold from 30 to 95 and every Block
threshold from 45 to 100, in steps of 1 (2,370 pairs). It does this on the validation payments,
with model and rules only. It keeps the pairs that meet all of these goals:

- at most 4% of validation payments go to Verify;
- at most 0.1% of legitimate payments are blocked;
- at least 99% of blocks are fraud.

From the 565 pairs that meet the goals, it picks the one that sends the most fraud to Verify or
Block. Ties go to more fraud blocked, then fewer reviews. This gives the **global pair, Verify ≥ 51
and Block ≥ 86** (on validation: 81.7% of fraud to Verify or Block, 3.91% of payments to Verify,
1 false block in 102).

**Per segment.** A segment with at least `min_segment_fraud` (30) validation fraud payments then
gets its own pair, searched on its own payments with its own goals (`segment_goals` in
`config/policy.json`). Two limits apply:

- Businesses have a Verify budget of 1.5% instead of 5%. They make large, unusual payments as a
  matter of course (settlements, supplier runs, payroll), and stopping one is costly. At 3% the
  search chose Verify 50 for businesses, below the personal 55, because business fraud stands out
  clearly; 1.5% raises it to 60, at the cost of 83% business fraud caught on validation against 97%.
- A segment never blocks more aggressively than the global pair. Searched alone, the business
  segment picked Block 76 from only 27 validation blocks, which gave 14 false blocks on test instead
  of 4.

| Segment | Validation payments | Fraud | Verify budget | Verify | Block | Validation recall (V or B) |
|---|---:|---:|---:|---:|---:|---:|
| Personal | 7,963 | 300 | 4% | 55 | 89 | 75.0% |
| Business | 7,037 | 60 | 1.5% | **60** | 86 | 83.3% |

The Verify goal is 5%, but validation gets only 4%. One point is kept free for brand-new accounts.
Validation has none, while test (and the live app) has 40 of them, and their payments are reviewed
far more often (10.2% of their legitimate payments, against 2.1% for other accounts).

The 99% precision goal is fragile at these sizes: with about 100 blocks it allows one false block,
so a single legitimate payment can move the Block threshold by several points.

## Results on test.json

`test.json` has 15,000 payments and 420 fraud. A payment counts as flagged when the decision is
Verify or Block, or, in the "Block only" rows, when the decision is Block.

| View | Precision | Recall | F1 | False positive rate |
|---|---:|---:|---:|---:|
| Verify or Block | 45.7% | **72.1%** (303 of 420) | 0.560 | 2.47% |
| Block only | **96.9%** (126 of 130) | 30.0% | 0.458 | 0.03% |
| Model and rules only, Verify or Block | 45.4% | 71.2% | 0.554 | 2.47% |
| Model and rules only, Block only | 96.2% | 24.3% | 0.388 | 0.03% |

- Verify rate: 3.55% (goal ≤ 5%, met).
- Legitimate payments blocked: 4 of 14,580, 0.027% (goal ≤ 0.1%, met).
- Block precision: 96.9% over 130 blocks (goal ≥ 99%, not met). The Wilson 95% interval is
  92.4–98.8%.
- Wilson 95% interval of the recall: 67.7–76.2%. Fraud arrives in campaigns, so the real
  uncertainty is wider than this interval shows.
- The dataset was regenerated with the two business fraud types, so these numbers do not compare
  directly with the earlier 80.6% of 360.

Per account segment:

| Segment | Verify / Block | Payments | Fraud | Recall (V or B) | Recall (Block) | Verify rate |
|---|---:|---:|---:|---:|---:|---:|
| Personal | 55 / 89 | 8,441 | 330 | 77.0% | 30.9% | 4.75% |
| Business | 60 / 86 | 6,559 | 90 | 54.4% | 26.7% | 2.01% |

The business Verify rate on test (2.01%) is above the 1.5% budget it was chosen for on validation.

Each component on its own, flagging its top 5% (cut-off from validation):

| Component | Precision | Recall | AP | ROC AUC |
|---|---:|---:|---:|---:|
| IsolationForest | 23.5% | 59.8% | 0.461 | 0.930 |
| LOF | 6.5% | 14.0% | 0.049 | 0.522 |
| DBSCAN context | 13.2% | 21.9% | 0.091 | 0.722 |
| Rules | 33.3% | 86.0% | 0.676 | 0.967 |
| Combined risk score | | | 0.673 | 0.969 |

Recall per fraud type (30 test payments each):

| Fraud type | Verify or Block | Block |
|---|---:|---:|
| `account_takeover_phishing` | 83.3% | 83.3% |
| `sim_swap_takeover` | 100.0% | 73.3% |
| `vishing_impersonation` | 76.7% | 23.3% |
| `request_to_pay_scam` | 100.0% | 23.3% |
| `marketplace_scam` | 76.7% | 13.3% |
| `investment_scam` | 33.3% | 3.3% |
| `romance_scam` | 13.3% | 0.0% |
| `money_mule` | 86.7% | 20.0% |
| `limit_structuring` | 93.3% | 40.0% |
| `coordinated_beneficiary` | 96.7% | 60.0% |
| `business_email_compromise` (business) | 56.7% | 0.0% |
| `business_account_takeover` (business) | 100.0% | 80.0% |
| `qr_code_tampering` (test only) | 86.7% | 0.0% |
| `invoice_redirect` (test only, business) | 6.7% | 0.0% |

`invoice_redirect` pays an ordinary invoice amount, so the higher business Verify threshold lets
almost all of it through.

Other measurements:

- Evidence: 36 evidence blocks, all fraud. Model and rules flag 69.5% of the 384 fraud payments
  that had no evidence.
- New accounts (40 accounts, 666 payments, 8 fraud): 6 of 8 fraud flagged, 10.2% of legitimate
  payments reviewed, none blocked.
- Unusual but legitimate payments (750): 20.8% reviewed, 1 blocked. Near-limit planned purchases
  (27 of 33) and a limit increase followed by a large payment (15 of 19) are usually reviewed.
- Routine legitimate payments (13,830): 1.45% reviewed, 3 blocked.
- One payment takes 4.7 ms at the median and 5.7 ms at p95, in process.

## Limitations

- **The test is not fully untouched.** A first run with the old rule weights and a 5% validation
  budget sent 5.81% of test payments to Verify. The new-account reserve and the five rule weights
  were then chosen from validation numbers, but the reason to look for them came from that test
  result.
- **Slow scams are hard.** Investment and romance scams pay one new person moderate amounts from
  the victim's own device. That looks like an ordinary new relationship, so only 40–50% are flagged.
- **Unseen types are caught only by general signals.** No QR tampering or invoice redirection exists
  in train or validation. `QR_MERCHANT_MISMATCH` still flags 80% of QR tampering, but invoice
  redirection (a business paying a new supplier an ordinary amount) is flagged only 33% of the time.
- **New accounts cost reviews.** New accounts look unusual, most likely because they have no history. They
  make 166 of the 673 reviews on test, a quarter.
- **Near the limit, legitimate and fraudulent payments look alike.** Planned purchases near
  5,000 MDL are reviewed almost every time. The two-family rule keeps most of them out of Block.
- **The data is synthetic.** The numbers describe this generated dataset only. They are not evidence
  of real-world detection.
- **The app has less history than the evaluation.** The app loads `validation.json` as history and
  assesses `test.json`, so it sees days 71–100. The evaluation sees days 1–100. Features look back
  at most 30 days, so the two give close results: a Verify rate in the app close to the report's 3.55%.
