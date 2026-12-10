# Reconciliation data and API contract

**PROPOSED — PHASE 2, NOT IMPLEMENTED.** Phase 1 has merchant-scoped payment, settlement, invoice, and statement reads. Reconciliation and Alerts currently render placeholders. This contract defines a future read-only matching workflow for the synthetic `soi-2026-0504-jonas` schema.

## 1. Sources and relationships

| Source | Physical and logical relationships | Purpose |
| --- | --- | --- |
| `merchants` | `merchant_id` is the primary key. `merchant_code` is unique. The current demo allowlist uses `DEMO-M001` and `DEMO-M002`. | Defines merchant scope for every read and comparison. |
| `transactions` | `merchant_id` references `merchants.merchant_id`. Nullable `settlement_id` references `settlements.settlement_id`. This foreign key alone does not enforce same-merchant ownership. `transaction_reference` is globally unique. | Records individual payments, their recorded status, amount and transaction time. The payment reference identifies the individual evidence row. |
| `settlements` | `merchant_id` references `merchants.merchant_id`. `settlement_id` identifies the batch and `settlement_reference` is globally unique. Multiple transactions may link to one batch. | Records batch gross, fees, net, settlement state, expected date, and nullable settled date. |
| `invoices` | `merchant_id` references `merchants.merchant_id`. `invoice_number` is globally unique. The table has no transaction or settlement foreign key. | Records monthly service-fee bills with billing dates, issue and due dates, amount due and invoice state. Invoice amounts are excluded from settlement matching. |
| Proposed `settlement_statements` | `merchant_id` references `merchants.merchant_id`. `statement_reference` is globally unique and `statement_id` is the primary key. | Defines an independently issued statement and its inclusive reporting dates and issue date. |
| Proposed `settlement_statement_entries` | `statement_id` references the header. `(statement_id, settlement_reference)` is unique. `settlement_reference` is a logical join key to a batch, with no settlement foreign key. | Holds independently reported gross, fees, net, optional reported settlement date, and an optional synthetic fixture note. Unmatched references can be stored. |

The batch represents a payout grouping. The statement is a separate report of batches. The monthly service-fee invoice is a separate billing record. Preserve that distinction in calculations, exception messages, and displays.

[Base seed](../../database/nets_merchant_portal_seed.sql) · [Proposed statement migration](../../database/migrations/001_settlement_statements.sql) · [Transaction and settlement API](../phase1-hakim-handover.md) · [Statement and invoice API](../phase1-daniel-handover.md)

## 2. Match transactions to their batches

1. Select batches for the requested demo merchant. Filter the batch list by `expected_date` for a settlement schedule window. Read all linked payment evidence for each batch, including payments made before the selected schedule window.
2. Link on both `transactions.settlement_id = settlements.settlement_id` and `transactions.merchant_id = settlements.merchant_id`. Use `transaction_id` or the unique payment reference to identify and count each payment once. Use `settlement_reference` for display and statement matching. Similar amounts or dates provide context only.
3. Count and sum only linked `SUCCESS` transactions for the successful payment gross. Keep separate evidence counts for the other statuses. A non-success record linked to a batch is unexpected under the seed rules and can be reviewed without including it in the successful amount.
4. Compare the linked successful gross to the batch’s recorded gross. Return both values, the signed difference, and the reference. A nonzero difference yields `GROSS_MISMATCH`. A batch with no eligible evidence gets `NO_LINKED_SUCCESS` and is incomplete even if both amounts are zero.
5. Leave an unlinked `SUCCESS` transaction unassigned. Classifying it as missing a payout requires a batch assignment deadline or source evidence outside the current schema. Flag broken or out-of-scope links as `INVALID_BATCH_LINK` on the owning transaction, without returning the other merchant’s row.

The detail API already hides links outside the selected merchant and can return `settlementId: null` for an invalid link. Phase 2 will need a scoped server query over the stored link to distinguish invalid links from genuinely unassigned payments. Read one consistent snapshot for each evaluation.

## 3. Amounts and difference direction

All checks use MySQL `DECIMAL` arithmetic or exact integer cents. Return SGD results as signed decimal strings with two fractional digits. Equality is equality in cents. Unknown source values are null with an explicit unavailable reason. The schema provides stored fees only, so calculating a fee rate, tax, or bank credit requires a separate source.

| Field | Computation or source |
| --- | --- |
| `linkedSuccessfulGross` | Sum the eligible payment amounts for the batch. |
| `recordedGross` | `settlements.gross_amount`. |
| `recordedFees` | `settlements.fees_amount`, the applicable stored fees for that batch. |
| `expectedNet` | `recordedGross - recordedFees`, the batch’s internal arithmetic check. |
| `recordedNet` | `settlements.net_amount`. This is the stored batch figure. |
| `grossDelta` | `recordedGross - linkedSuccessfulGross`. A positive value means the recorded gross is higher. |
| `netDelta` | `recordedNet - expectedNet`. A nonzero value yields `NET_MISMATCH`. |

The net arithmetic check and the payment gross check are independent. If recorded gross differs from linked successful gross and `netDelta` is zero, the batch is still an exception. For investigation, a derived value of `linkedSuccessfulGross - recordedFees` may be labelled **net based on linked payments**. Keep the batch arithmetic check separate from both this diagnostic and the statement comparison.

## 4. Match independent statement entries

1. Read the explicitly selected statement header by merchant and `statementId`. Its `period_start` and `period_end` are inclusive dates. For this proposed payout-oriented demo rule, use a batch’s `settled_date` to decide if it belongs in the statement period. Use the statement’s own period regardless of the internal batch schedule’s expected-date filter. Display both windows.
2. Read entries only through that header. Match each entry’s exact canonical `settlement_reference` to one same-merchant batch. Look up the reference before applying the period check. If there is no same-merchant match, yield `UNMATCHED_STATEMENT_REFERENCE` on the entry. An exact reference owned by another merchant produces the same public result.
3. Use stored values from each independent source. Compare `reported_gross_amount` to `gross_amount`, `reported_fees_amount` to `fees_amount`, and `reported_net_amount` to `net_amount`. Return statement minus batch for each signed difference. Use `STATEMENT_GROSS_MISMATCH`, `STATEMENT_FEES_MISMATCH`, and `STATEMENT_NET_MISMATCH` independently. The fixture note explains a test case. The comparison itself uses the stored numbers.
4. Confirm that the matched batch is `PAID` with a settled date inside the reporting period. If it is unsettled or the paid date is outside the period, show the known reference and `STATEMENT_BATCH_NOT_PAID` or `STATEMENT_OUT_OF_PERIOD`. A paid batch with no settled date is incomplete. If the statement date is provided and differs from the batch settled date or is outside the period, add `STATEMENT_DATE_MISMATCH`. The amount differences remain available on a matched reference. A null reported date stays unknown.
5. Detect `MISSING_STATEMENT_ENTRY` by checking all same-merchant paid batches with a settled date in the header window against the statement references. Use this rule only when coverage of the complete merchant and period has been explicitly confirmed. With unknown coverage, mark the presence check incomplete and retain per-entry checks. A header’s dates alone do not establish completeness. Pending and delayed batches are excluded from this missing-entry test.

Select one header at a time, including when reporting periods overlap. An absent statement table or unconfirmed completeness is a dependency state, separate from a confirmed discrepancy. In the proposed fixture, `SET-M001-002` reports `218.15` gross, `4.20` fees, and `213.95` net. Its internal batch stores `218.15`, `3.20`, and `214.95`. The deltas are respectively `0.00`, `1.00`, and `-1.00`. The statement is internally arithmetically consistent, so that check alone cannot find the mismatch.

## 5. Recorded states and reference dates

| Status | Reconciliation treatment |
| --- | --- |
| Transaction `SUCCESS` | Eligible for linked gross when the batch belongs to the same merchant. |
| Transaction `FAILED` | Excluded from linked gross. Available for failed-payment alerts. |
| Transaction `PENDING` | Excluded from linked gross until the recorded status is `SUCCESS`. |
| Transaction `REFUNDED` | Excluded from linked gross. No automatic deduction or reallocation to a different batch. |
| Settlement `PAID` | Shows stored `settled_date`. Validate date presence and compare amounts independently. A late paid batch may have settled after its expected date. |
| Settlement `PENDING` | Unsettled according to the stored state. Show `expected_date` and evaluate overdue separately if a reference date is supplied. |
| Settlement `DELAYED` | Show the stored delayed state and expected date. Its presence does not depend on the computer’s current date. |

The simplified transaction model stores current status and a single amount, with no original-payment link, refund amount, refund timestamp, or reversal history. It cannot reliably reconstruct refund-adjusted payouts or confirm whether a refund is partial. A payment’s current state can also change the gross comparison for an older batch. Add linked refund events and accounting rules before calculating historical refund-adjusted reconciliation.

Treat `expected_date` and `settled_date` as Singapore calendar dates. Require an explicit `asOfDate` for an overdue flag. Set `overdueAsOf` only for an unpaid batch with null settled date whose expected date is strictly before that date. A batch due on the reference date is still due that day. An absent reference date yields null. Store and show the original settlement status separately from this flag. For deterministic demo tests, use **7 Dec 2026**. `SET-M001-004` was due on 6 Dec and is stored as delayed. `SET-M001-003` is pending and due 10 Dec. `asOfDate` drives the date comparison and does not reconstruct historical statuses.

## 6. Merchant isolation

Validate a single merchant ID and use it in every base query, join, aggregate, and result lookup. Scope statement entries through their merchant-owned header. Use both merchant ID and reference when joining batches to statement entries, and merchant ID plus settlement ID when joining linked transactions. A foreign or missing resource returns the same scoped 404. Never include another merchant’s amounts, references, or profile in an exception. Recheck scope for result pages, drilldowns, and alerts.

The current Demo Merchant Selector selects synthetic rows in an unauthenticated, loopback-only prototype. Phase 4 must derive authorisation from the server-side identity and enforce merchant access on every request. Treat request parameters as filter inputs.

## 7. Reconciliation API design

**PROPOSED — PHASE 2, NOT IMPLEMENTED.**

Require a positive unsigned integer `merchantId` for each route. Range-based reads take `startDate` and `endDateExclusive` in `YYYY-MM-DD` and filter the batch schedule by expected date. Optional `asOfDate` controls overdue flags. Optional `statementId` selects the independent statement and its own paid-date window. Require an explicit `statementCoverage=complete` for missing-entry checks. Default to `unknown`. Validate date order, ID format, filter values, and page bounds.

| Future endpoint | Parameters and response |
| --- | --- |
| `GET /api/reconciliation/summary` | Base range and optional statement and reference date. Return scope and windows, count of batches by recorded status and internal result, grouped exceptions by code, and statement comparison availability. Keep batch and entry counts separately identified. |
| `GET /api/reconciliation/results` | Base options, `page`, `pageSize`, optional `result=MATCHED\|EXCEPTION\|INCOMPLETE`. Return `results` with batch reference, statuses, evidence count, monetary comparisons, and issue codes. Sort by expected date descending and settlement ID descending. |
| `GET /api/reconciliation/exceptions` | Base options, `page`, `pageSize`, optional `code`. Return a stable list of exception items with `code`, `subjectType`, scoped subject ID and reference, comparison field, source values and signed delta when applicable, and a short description. A standalone exception from an unmatched reference can have a statement entry subject. Order by subject type, ID and code for repeatable paging. |
| `GET /api/reconciliation/settlements/:settlementId` | Merchant, optional reference date and statement. Return the same-merchant batch, scoped payment references with statuses and amounts, and all applicable checks and issue codes. |
| `POST /api/reconciliation/preview` | Optional execution endpoint if the team agrees. JSON supplies the same scope, window, and coverage inputs plus explicit `dryRun: true`. Return the summary and issue counts from one evaluation. Preview is in memory. Persistent execution, lifecycle, and audit storage require separate approval. |
| `GET /api/reconciliation/alerts` | Merchant, range and explicit `asOfDate`. Return proposed alert candidates, evaluated scope, and unavailable rules with reason codes. Proposed alert evaluation is read-only. Actual notification persistence is future work. |

Return `merchantId`, `currency: "SGD"`, `timeZone: "Asia/Singapore"`, actual scope dates and read timestamp. Use the current `{ page, pageSize, total, totalPages }` metadata with a proposed maximum page size of 100. Distinguish a tested match, an exception, and insufficient evidence. Expose `settlementStatus` and `overdueAsOf` separately. Batch result is `EXCEPTION` when an internal mismatch or invalid evidence is confirmed, `INCOMPLETE` when essential evidence is missing, otherwise `MATCHED`. Statement comparison has its own state. Summary and result filters use the internal batch state for batch results. Return user-safe errors with `error` and optional `code`. Invalid inputs are 400, missing or out-of-scope IDs are 404, and unavailable sources are 503. A request for an explicit statement whose tables are missing yields `STATEMENT_SETUP_REQUIRED`. Settlement-only reads continue and report the statement dependency as unavailable when summarising overall readiness.

The following illustrative future result uses verified seed amounts for merchant 1 batch `SET-M001-001`.

```json
{
  "settlementId": 1001,
  "settlementReference": "SET-M001-001",
  "settlementStatus": "PAID",
  "result": "MATCHED",
  "successfulTransactionCount": 3,
  "linkedSuccessfulGross": "148.60",
  "recordedGross": "148.60",
  "recordedFees": "2.10",
  "expectedNet": "146.50",
  "recordedNet": "146.50",
  "grossDelta": "0.00",
  "netDelta": "0.00",
  "issueCodes": []
}
```

## 8. Phase 2 reconciliation test scenarios

Additional rows below are proposed for isolated test fixtures. Keep the shared seed financial amounts intact.

| Scenario and purpose | Required synthetic records | Expected result | Actual coverage and additional fixture |
| --- | --- | --- | --- |
| Correct transaction-to-batch and statement match | Merchant 1 batch `SET-M001-001`, payments `TXN-M001-001`–`003`, and Daniel’s corresponding statement entry | Three successes with gross `148.60` and expected net `146.50`. Batch deltas zero. All statement deltas zero when available. | Base batch and payments verified on Azure. The independently stored entry is in the proposed migration only. |
| Settlement gross mismatch | New batch with recorded gross `100.00`, fees `2.00`, net `98.00`, and linked successful payment `101.00` | `GROSS_MISMATCH`, gross delta `-1.00`, internal net delta `0.00`. | All seven live seeded batches balance. Add this new batch and payment in isolation. |
| Settlement net mismatch | New batch with gross `100.00`, fees `2.00`, net `97.00`, and linked successful payment `100.00` | `NET_MISMATCH`, expected net `98.00`, net delta `-1.00`. | All seven live seeded net calculations balance. Add this new linked pair. |
| Independently reported statement mismatch | Daniel’s `SET-M001-002` entry and the existing batch | Statement gross delta `0.00`, fee delta `1.00`, net delta `-1.00`. Fee and net exception codes only. | Batch verified live. Entry is in the unapplied migration and represented in the isolated statement fixture. Add a separate entry with a different reported gross to exercise the gross-only check. |
| Missing statement entry | Merchant 2 test header for 1–5 Dec with confirmed full coverage and no entry for paid batch `SET-M002-001` | `MISSING_STATEMENT_ENTRY` when completeness is confirmed. Unknown coverage yields an incomplete presence check. | The current proposed statement includes that batch. Add an isolated incomplete-entry case with its own header. |
| Unmatched statement reference | Same-merchant statement entry with synthetic reference `SET-DEMO-MISSING-001` and no matching settlement | `UNMATCHED_STATEMENT_REFERENCE`. No amount delta is guessed. | The schema permits absent logical matches. Add an independent entry in isolation. |
| Failed transaction exclusion | Seed transaction `TXN-M001-011` or `TXN-M002-003` | Excluded from successful gross. Failure remains an alert candidate for its owner. | Both are in the base seed. No extra row for exclusion. A deliberately linked failure can extend data-quality coverage. |
| Pending transaction exclusion | Seed transaction `TXN-M001-012` | Excluded from successful gross. Its stored payment state remains pending. | Covered by base seed. No extra row for exclusion. |
| Pending settlement | Seed batch `SET-M001-003`, due 10 Dec, with null settled date. Use `asOfDate=2026-12-07`. | Display `PENDING`, overdue false, and exclude it from paid-date statement completeness. | Covered by base seed. No extra row for the pending case. |
| Delayed settlement | Seed batch `SET-M001-004`, due 6 Dec, with null settled date. Use `asOfDate=2026-12-07`. | Display `DELAYED`, overdue true, one delayed candidate, and exclude it from paid-date statement completeness. | Covered by base seed. No extra row for the delayed case. |
| Incorrect merchant association | Give an isolated merchant 1 payment the batch link for merchant 2’s `SET-M002-001`. Also try a merchant 1 header entry using the same reference. | Exclude the payment from that batch and surface only a scoped invalid link. Statement reference remains unmatched and no foreign record is disclosed. | Base seed links are valid. Hakim’s offline API fixture checks hiding foreign links. Add isolated engine fixtures for both cases. |
| Refunded payment exclusion | Seed transaction `TXN-M001-013` | Excluded from successful gross. Refund adjustment remains unavailable. | Base seed includes the refunded state. Linked refund event fixtures require later schema design. |
| Statement date boundary | Paid batch and an independently reported entry with one date outside the month or statement window | Return the scoped reference with a date or period issue. Amount checks remain independent. | Seeded statement dates align. Add a boundary fixture in isolation. |

## 9. Alert and notification requirements

**PROPOSED — PHASE 2, NOT IMPLEMENTED.** Store and display the recipient merchant’s safe reference, event type, observed status or calculated metric, window or relevant dates, severity, and concise action. Use the existing severity vocabulary `INFO`, `WARNING`, and `CRITICAL`. Initial severity and rule settings are team decisions.

| Rule | Inputs and trigger | Candidate recipient and subject | Deduplication |
| --- | --- | --- | --- |
| Failed payment | Scoped `transactions` row with current status `FAILED`, reference, timestamp, amount and channel. A failure observed in the requested window is a candidate. | Transaction owner. Show payment reference, date/time, amount and channel with a link to the scoped transaction when supported. | Stable merchant ID, rule code and transaction ID. Current schema supports one failure event per recorded transaction because it has no status-event history. |
| Delayed settlement | Scoped batch with status, expected date and settled date. Emit a candidate for stored `DELAYED` or an unpaid overdue batch under the explicit reference date rule. A paid batch is out of the ongoing delayed rule. | Settlement owner. Show batch reference, expected date, stored status, and overdue flag. | Stable merchant ID, rule code and settlement ID. Repeated evaluations or a move from overdue pending to stored delayed keep the same alert identity. |
| Unusual drop in sales | Validated merchant-scoped successful revenue for aligned, completed Singapore periods from the future analytics contract. Compare the relative drop with an agreed threshold. Comparisons with missing coverage, no completed days, or zero baseline yield no candidate. | Merchant whose completed sales fell. Show both windows, revenue amounts, and computed percentage decrease. | Stable merchant ID, rule code, comparison grain and both actual period boundaries. A re-evaluation of the same comparison keeps its identity. |

Alert previews may expose `ruleCode`, `merchantId`, `subjectReference`, the relevant date/period, `severity`, `title`, and `message`, plus coverage or reason fields when a rule cannot be evaluated. Hakim’s future notification centre consumes scoped records with `category`, `title`, `message`, `severity`, `is_read`, and `created_at` from the existing table. Agree a structured subject and durable deduplication key before persistence. Enforce uniqueness atomically for that key so retries and overlapping runs do not create another row. Marking a notice read is independent of whether the underlying condition remains open. Notification preferences, detailed processing logs, and reconciliation audit logs are additional team features for agreement.

[Analytics comparison and reporting contract](analytics-api.md) · [Manual settlement statement setup](../settlement-statements-migration.md)
